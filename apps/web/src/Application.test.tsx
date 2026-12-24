import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LignePaie, Moi, Paie } from '@openpayfit/api/contrats';
import { calculerPaie, CUMULS_VIDES } from '@openpayfit/paie';
import type * as ModuleApi from './api';
import { api, ErreurRequete, telechargerVirements } from './api';
import { Application } from './Application';
import { FournisseurSession } from './session';

vi.mock('./api', async (original) => {
  const reel = await original<typeof ModuleApi>();
  const simule = Object.fromEntries(Object.keys(reel.api).map((nom) => [nom, vi.fn()]));
  return { ...reel, api: simule, telechargerVirements: vi.fn() };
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
    moinsDeVingtSalaries: false,
    congesUnite: 'ouvrables',
    congesMoisReference: 6,
    congesFractionnement: true,
    tauxVersementMobilite: 0,
    complementaireSante: null,
    iban: null,
  },
};

function ligne(prime = 0, bulletinId: string | null = null): LignePaie {
  const primes = prime ? [{ libelle: 'Prime exceptionnelle', montant: prime }] : [];
  return {
    salarie: { id: 'e1', prenom: 'Camille', nom: 'Martin', emploi: 'Animatrice' },
    bulletinId,
    variables: {
      primes,
      heuresAbsence: 0,
      heuresMaladie: 0,
      heuresAssimilees: 0,
      remboursements: [],
      heuresMajorees: [],
      conges: [],
    },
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
      heuresMaladie: 0,
      heuresAssimilees: 0,
      remboursements: [],
      heuresMajorees: [],
      conges: [],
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

  it('IHM-PAI-004 : propose le fichier de virements et explique un refus dans la page', async () => {
    faux.paie.mockResolvedValue({
      ...BROUILLON,
      statut: 'validee',
      datePaiement: '2026-01-31',
      rouvrable: true,
      lignes: [ligne(0, 'b1')],
    });
    const telecharger = vi.mocked(telechargerVirements);
    telecharger.mockRejectedValueOnce(
      new ErreurRequete(409, 'IBAN manquant pour : Camille Martin.'),
    );
    afficher('/paies/2026-01');
    const bouton = await screen.findByRole('button', {
      name: 'Télécharger le fichier de virements pour la banque',
    });
    await userEvent.click(bouton);
    expect(telecharger).toHaveBeenCalledWith('2026-01');
    expect(await screen.findByText('IBAN manquant pour : Camille Martin.')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Télécharger les écritures pour la comptabilité' }),
    ).toHaveAttribute('href', '/api/paies/2026-01/ecritures.txt');
  });

  it('IHM-CNX-002 : un mot de passe oublié se redemande puis se choisit depuis le lien reçu', async () => {
    faux.moi.mockRejectedValue(new ErreurRequete(401, 'Session expirée.'));
    faux.demanderReinitialisation.mockResolvedValue(undefined);
    faux.reinitialiserMotDePasse.mockResolvedValue(undefined);
    const { unmount } = afficher('/connexion');
    await userEvent.click(await screen.findByRole('link', { name: 'Mot de passe oublié ?' }));
    await userEvent.type(screen.getByLabelText('Adresse e-mail'), 'd@exemple.org');
    await userEvent.click(screen.getByRole('button', { name: 'Envoyer le lien' }));
    expect(faux.demanderReinitialisation).toHaveBeenCalledWith('d@exemple.org');
    expect(await screen.findByText(/Si un compte existe avec cette adresse/)).toBeInTheDocument();
    unmount();

    afficher('/reinitialisation?jeton=abcdefghijklmnopqrstuvwxyz');
    await userEvent.type(
      await screen.findByLabelText('Nouveau mot de passe'),
      'un-autre-mot-de-passe',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer le mot de passe' }));
    expect(faux.reinitialiserMotDePasse).toHaveBeenCalledWith({
      jeton: 'abcdefghijklmnopqrstuvwxyz',
      motDePasse: 'un-autre-mot-de-passe',
    });
    expect(await screen.findByText(/Votre mot de passe est modifié/)).toBeInTheDocument();
  });

  it('IHM-PAI-005 : « Ajuster » permet de saisir les heures supplémentaires à 25 % et à 50 %', async () => {
    faux.enregistrerVariables.mockResolvedValue(ligne());
    afficher('/paies/2026-01');
    await userEvent.click(await screen.findByRole('button', { name: /Ajuster/ }));
    await userEvent.type(screen.getByLabelText('Heures supplémentaires à 25 %'), '8');
    await userEvent.type(screen.getByLabelText('Heures supplémentaires à 50 %'), '1,5');
    await userEvent.click(screen.getByRole('button', { name: 'Recalculer' }));
    expect(faux.enregistrerVariables).toHaveBeenCalledWith(
      '2026-01',
      'e1',
      expect.objectContaining({
        heuresMajorees: [
          { heures: 800, majoration: 25_000 },
          { heures: 150, majoration: 50_000 },
        ],
      }),
    );
  });

  it('IHM-PAI-006 : « Ajuster » permet de poser un congé, dont les jours ouvrables sont proposés', async () => {
    faux.enregistrerVariables.mockResolvedValue(ligne());
    afficher('/paies/2026-01');
    await userEvent.click(await screen.findByRole('button', { name: /Ajuster/ }));
    await userEvent.type(screen.getByLabelText('Congés payés du'), '2026-01-05');
    await userEvent.type(screen.getByLabelText('au (dernier jour d’absence)'), '2026-01-10');
    expect(screen.getByLabelText('Jours ouvrables décomptés')).toHaveValue('6');
    await userEvent.click(screen.getByRole('button', { name: 'Recalculer' }));
    expect(faux.enregistrerVariables).toHaveBeenCalledWith(
      '2026-01',
      'e1',
      expect.objectContaining({ conges: [{ debut: '2026-01-05', fin: '2026-01-10', jours: 600 }] }),
    );
  });

  it('IHM-PAI-007 : « Ajuster » distingue l’arrêt maladie des autres absences et repère une prime annuelle', async () => {
    faux.enregistrerVariables.mockResolvedValue(ligne());
    afficher('/paies/2026-01');
    await userEvent.click(await screen.findByRole('button', { name: /Ajuster/ }));
    await userEvent.clear(screen.getByLabelText('Arrêt maladie'));
    await userEvent.type(screen.getByLabelText('Arrêt maladie'), '35');
    await userEvent.clear(screen.getByLabelText('Montant de la prime'));
    await userEvent.type(screen.getByLabelText('Montant de la prime'), '2300');
    await userEvent.click(screen.getByLabelText(/Prime annuelle qui couvre aussi les congés/));
    await userEvent.click(screen.getByRole('button', { name: 'Recalculer' }));
    expect(faux.enregistrerVariables).toHaveBeenCalledWith(
      '2026-01',
      'e1',
      expect.objectContaining({
        heuresMaladie: 3_500,
        heuresAssimilees: 0,
        primes: [{ libelle: 'Prime exceptionnelle', montant: 230_000, horsConges: true }],
      }),
    );
  });
});
