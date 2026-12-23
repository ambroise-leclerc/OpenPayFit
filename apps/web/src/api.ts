import type {
  Connexion,
  ErreurApi,
  Inscription,
  LignePaie,
  Moi,
  Paie,
  Salarie,
  SalarieEnregistre,
  Structure,
  TableauDeBord,
  Variables,
} from '@openpayfit/api/contrats';

/** Erreur renvoyée par l'API, avec le détail par champ quand il existe. */
export class ErreurRequete extends Error {
  constructor(
    readonly statut: number,
    message: string,
    readonly champs: Record<string, string> = {},
  ) {
    super(message);
  }
}

async function requete<T>(methode: string, chemin: string, corps?: unknown): Promise<T> {
  let reponse: Response;
  try {
    reponse = await fetch(`/api${chemin}`, {
      method: methode,
      credentials: 'same-origin',
      headers: corps === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: corps === undefined ? undefined : JSON.stringify(corps),
    });
  } catch {
    throw new ErreurRequete(0, 'Connexion impossible. Vérifiez votre réseau puis réessayez.');
  }
  if (reponse.status === 204) return undefined as T;
  const contenu: unknown = await reponse.json().catch(() => null);
  if (!reponse.ok) {
    const erreur = contenu as ErreurApi | null;
    throw new ErreurRequete(
      reponse.status,
      erreur?.erreur ?? 'Une erreur inattendue est survenue.',
      erreur?.champs,
    );
  }
  return contenu as T;
}

export const api = {
  moi: () => requete<Moi>('GET', '/moi'),
  inscrire: (donnees: Inscription) => requete<Moi>('POST', '/inscription', donnees),
  connecter: (donnees: Connexion) => requete<Moi>('POST', '/connexion', donnees),
  deconnecter: () => requete<void>('POST', '/deconnexion'),
  enregistrerStructure: (donnees: Structure) => requete<Moi>('PUT', '/structure', donnees),

  salaries: () => requete<SalarieEnregistre[]>('GET', '/salaries'),
  creerSalarie: (donnees: Salarie) => requete<SalarieEnregistre>('POST', '/salaries', donnees),
  modifierSalarie: (id: string, donnees: Salarie) =>
    requete<SalarieEnregistre>('PUT', `/salaries/${id}`, donnees),
  supprimerSalarie: (id: string) => requete<void>('DELETE', `/salaries/${id}`),

  tableauDeBord: () => requete<TableauDeBord>('GET', '/tableau-de-bord'),
  paie: (periode: string) => requete<Paie>('GET', `/paies/${periode}`),
  enregistrerVariables: (periode: string, salarieId: string, variables: Variables) =>
    requete<LignePaie>('PUT', `/paies/${periode}/salaries/${salarieId}`, variables),
  validerPaie: (periode: string, datePaiement: string) =>
    requete<Paie>('POST', `/paies/${periode}/validation`, { datePaiement }),
  rouvrirPaie: (periode: string) => requete<Paie>('DELETE', `/paies/${periode}/validation`),
};

export const liens = {
  apercu: (periode: string, salarieId: string) =>
    `/api/paies/${periode}/salaries/${salarieId}/apercu.pdf`,
  bulletin: (id: string) => `/api/bulletins/${id}.pdf`,
  bulletins: (periode: string) => `/api/paies/${periode}/bulletins.pdf`,
};
