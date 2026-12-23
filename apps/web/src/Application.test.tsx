import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LignePaie, Moi, Paie } from '@openpayfit/api/contrats';
import { calculerPaie, CUMULS_VIDES } from '@openpayfit/paie';
import type * as ModuleApi from './api';
import { api, ErreurRequete } from './api';
import { Application } from './Application';
import { FournisseurSession } from './session';

vi.mock('./api', async (original) => {
  const reel = await original<typeof ModuleApi>();
  const simule = Object.fromEntries(Object.keys(reel.api).map((nom) => [nom, vi.fn()]));
  return { ...reel, api: simule };
});

const faux = vi.mocked(api);

const MOI: Moi = {
  utilisateur: { id: 'u1', nom: 'Dominique Durand', email: 'd@exemple.org' },
  structure: {
    id: 's1',
    raisonSociale: 'Les Jardins Partagés',
    forme: 'association',
    siret: '73282932000074',
    codeNaf: '9499Z',
    adresse: '12 rue des Lilas',
    codePostal: '69003',
    ville: 'Lyon',
    conventionCollective: 'ÉCLAT',
    effectif: 'moins_11',
    tauxAtmp: 1_200,
    assujettiTaxeApprentissage: true,
    tauxVersementMobilite: 0,
    complementaireSante: null,
  },
};

function ligne(prime = 0, bulletinId: string | null = null): LignePaie {
  const primes = prime ? [{ libelle: 'Prime exceptionnelle', montant: prime }] : [];
  return {
    salarie: { id: 'e1', prenom: 'Camille', nom: 'Martin', emploi: 'Animatrice' },
    bulletinId,
    variables: { primes, heuresAbsence: 0, remboursements: [] },
    paie: calculerPaie({
      periode: '2026-01',
      employeur: {
        effectif: 'moins_11',
        tauxAtmp: 1_200,
        assujettiTaxeApprentissage: true,
        tauxVersementMobilite: 0,
      },
      statut: 'non_cadre',
      heuresMensuelles: 15_167,
      salaireBase: 230_000,
      primes,
      heuresAbsence: 0,
      remboursements: [],
      complementaireSante: null,
      tauxImpot: null,
      cumulsAnterieurs: CUMULS_VIDES,
    }),
  };
}

const BROUILLON: Paie = {
  periode: '2026-01',
  statut: 'brouillon',
  datePaiement: null,
  rouvrable: false,
  blocage: null,
  lignes: [ligne()],
};

function afficher(chemin: string) {
  return render(
    <FournisseurSession>
      <MemoryRouter initialEntries={[chemin]}>
        <Application />
      </MemoryRouter>
    </FournisseurSession>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  faux.moi.mockResolvedValue(MOI);
  faux.salaries.mockResolvedValue([]);
  faux.tableauDeBord.mockResolvedValue({ periodeCourante: '2026-01', paies: [] });
  faux.paie.mockResolvedValue(BROUILLON);
});

describe('connexion', () => {
  it('IHM-CNX-001 : affiche sous le champ les erreurs renvoyées par l’API', async () => {
    faux.moi.mockRejectedValue(new ErreurRequete(401, 'Session expirée.'));
    faux.inscrire.mockRejectedValue(
      new ErreurRequete(400, 'Certaines informations sont à corriger.', {
        motDePasse: 'Au moins 10 caractères.',
      }),
    );
    afficher('/inscription');
    await userEvent.type(await screen.findByLabelText('Votre nom'), 'Dominique');
    await userEvent.type(screen.getByLabelText('Adresse e-mail'), 'd@exemple.org');
    await userEvent.type(screen.getByLabelText('Mot de passe'), 'court');
    await userEvent.click(screen.getByRole('button', { name: 'Créer mon compte' }));

    const alerte = await screen.findByRole('alert');
    expect(alerte).toHaveTextContent('Au moins 10 caractères.');
    expect(screen.getByLabelText('Mot de passe')).toHaveAttribute('aria-invalid', 'true');
  });
});

describe('démarrage et accueil', () => {
  it('IHM-DEM-001 : sans structure, seul le démarrage guidé est accessible', async () => {
    faux.moi.mockResolvedValue({ ...MOI, structure: null });
    afficher('/salaries');
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(
      /Présentez-nous votre structure/,
    );
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    expect(faux.salaries).not.toHaveBeenCalled();
  });

  it('IHM-ACC-001 : propose d’ajouter un salarié, puis la paie du mois', async () => {
    const { unmount } = afficher('/');
    expect(
      await screen.findByRole('heading', { name: 'Ajoutez votre premier salarié' }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Préparer la paie/)).not.toBeInTheDocument();
    unmount();

    faux.salaries.mockResolvedValue([{ id: 'e1' } as never]);
    afficher('/');
    expect(
      await screen.findByRole('heading', { name: 'Paie de janvier 2026' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Préparer la paie' })).toHaveAttribute(
      'href',
      '/paies/2026-01',
    );
  });
});

describe('paie du mois', () => {
  it('IHM-PAI-001 : montre le brut, le net, les totaux et les avertissements', async () => {
    afficher('/paies/2026-01');
    expect(
      await screen.findByRole('heading', { name: 'Paie de janvier 2026' }),
    ).toBeInTheDocument();
    const salarie = screen.getByText('Camille Martin').closest('li')!;
    expect(within(salarie).getByText('2 300,00 €')).toBeInTheDocument();
    expect(within(salarie).getByText(/taux neutre/)).toBeInTheDocument();
    expect(screen.getByText('Coût total employeur')).toBeInTheDocument();
  });

  it('IHM-PAI-002 : « Ajuster » puis « Recalculer » met la ligne à jour sans recharger', async () => {
    faux.enregistrerVariables.mockResolvedValue(ligne(15_000));
    afficher('/paies/2026-01');
    await userEvent.click(
      await screen.findByRole('button', { name: /Ajuster la paie de Camille Martin/ }),
    );
    const montant = screen.getByLabelText('Montant de la prime');
    await userEvent.clear(montant);
    await userEvent.type(montant, '150');
    await userEvent.click(screen.getByRole('button', { name: 'Recalculer' }));

    await waitFor(() => expect(screen.getByText('2 450,00 €')).toBeInTheDocument());
    expect(faux.enregistrerVariables).toHaveBeenCalledWith('2026-01', 'e1', {
      primes: [{ libelle: 'Prime exceptionnelle', montant: 15_000 }],
      heuresAbsence: 0,
      remboursements: [],
    });
    expect(faux.paie).toHaveBeenCalledTimes(1);
    expect(screen.queryByLabelText('Montant de la prime')).not.toBeInTheDocument();
  });

  it('IHM-PAI-003 : après validation, donne les bulletins et ne propose plus de modifier', async () => {
    faux.validerPaie.mockResolvedValue({
      ...BROUILLON,
      statut: 'validee',
      datePaiement: '2026-01-31',
      rouvrable: true,
      lignes: [ligne(0, 'b1')],
    });
    afficher('/paies/2026-01');
    await userEvent.click(await screen.findByRole('button', { name: 'Valider la paie' }));

    const lot = await screen.findByRole('link', { name: 'Télécharger tous les bulletins' });
    expect(lot).toHaveAttribute('href', '/api/paies/2026-01/bulletins.pdf');
    expect(
      screen.getByRole('link', { name: /Bulletin \(PDF\) de Camille Martin/ }),
    ).toHaveAttribute('href', '/api/bulletins/b1.pdf');
    expect(faux.validerPaie).toHaveBeenCalledWith('2026-01', '2026-01-31');
    expect(screen.queryByRole('button', { name: /Ajuster/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Rouvrir cette paie' })).toBeInTheDocument();
  });
});
