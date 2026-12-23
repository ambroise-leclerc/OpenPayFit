import type { Periode } from './periode';
import type { ResultatPaie, Statut } from './types';

export type Contrat = 'cdi' | 'cdd';

/**
 * Bulletin de paie complet et autoportant. Figé à la validation de la paie,
 * il contient tout ce qu'il faut pour rééditer le document à l'identique,
 * même si la fiche du salarié ou de la structure change ensuite (ADR-0006).
 */
export interface DocumentBulletin {
  periode: Periode;
  /** Date de paiement, « AAAA-MM-JJ ». */
  datePaiement: string;
  employeur: {
    raisonSociale: string;
    adresse: string;
    codePostal: string;
    ville: string;
    siret: string;
    codeNaf: string;
    conventionCollective: string;
  };
  salarie: {
    prenom: string;
    nom: string;
    adresse: string;
    codePostal: string;
    ville: string;
    numeroSecuriteSociale: string;
    matricule: string;
    emploi: string;
    classification: string;
    statut: Statut;
    contrat: Contrat;
    dateEntree: string;
  };
  paie: ResultatPaie;
}
