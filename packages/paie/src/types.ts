import type { Centimes, CentiHeures, Taux } from './montants';
import type { Conges, IndemniteConges, PriseConges, ReglesConges, SoldeFinContrat } from './conges';
import type { Periode } from './periode';

export type TrancheEffectif = 'moins_11' | 'de_11_a_49' | '50_et_plus';
export type Statut = 'non_cadre' | 'cadre';

/** Paramètres de l'employeur qui influent sur le calcul. */
export interface Employeur {
  effectif: TrancheEffectif;
  /** Taux accidents du travail – maladies professionnelles notifié par la Carsat. */
  tauxAtmp: Taux;
  /** Vrai dans le cas général ; les associations y sont soumises depuis le 1er mars 2026. */
  assujettiTaxeApprentissage: boolean;
  /** Taux du versement mobilité de la commune ; 0 si non assujetti. */
  tauxVersementMobilite: Taux;
  /**
   * Pour la tranche de 11 à 49 salariés seulement : vrai si l'effectif est inférieur à 20,
   * seuil de la déduction forfaitaire sur les heures supplémentaires. Faux à défaut.
   */
  moinsDe20Salaries?: boolean;
}

/** Heures supplémentaires (temps plein) ou complémentaires (temps partiel) d'un même taux de majoration. */
export interface HeuresMajorees {
  heures: CentiHeures;
  /** Majoration, en millièmes de pour cent : 25 000 pour 25 %. */
  majoration: Taux;
}

export interface LigneLibre {
  libelle: string;
  montant: Centimes;
  /**
   * Pour une prime : vrai si elle couvre l'année, congés compris (treizième mois, prime de fin
   * d'année) ; elle reste alors hors de l'assiette de l'indemnité de congés.
   */
  horsConges?: boolean;
}

export interface ComplementaireSante {
  partSalariale: Centimes;
  partPatronale: Centimes;
}

/**
 * Cumuls du 1er janvier à la fin du mois précédent, chez le même employeur.
 * Ils permettent la régularisation progressive des tranches et de la réduction générale.
 */
export interface Cumuls {
  brut: Centimes;
  plafond: Centimes;
  /** Smic de référence cumulé (réduction générale). */
  smic: Centimes;
  reductionGenerale: Centimes;
  netImposable: Centimes;
  impot: Centimes;
  /**
   * Rémunération brute d'heures supplémentaires déjà exonérée d'impôt dans l'année.
   * Absent des bulletins antérieurs à la prise en charge de ces heures : vaut alors 0.
   */
  heuresExonerees?: Centimes;
  /** Même cumul, net de CSG déductible : c'est le montant porté sur le bulletin. */
  netExonere?: Centimes;
}

export const CUMULS_VIDES: Cumuls = {
  brut: 0,
  plafond: 0,
  smic: 0,
  reductionGenerale: 0,
  netImposable: 0,
  impot: 0,
};

export interface EntreePaie {
  periode: Periode;
  employeur: Employeur;
  statut: Statut;
  /** Durée mensuelle contractuelle (15 167 pour un temps plein à 35 h). */
  heuresMensuelles: CentiHeures;
  salaireBase: Centimes;
  /** Primes et indemnités soumises à cotisations. */
  primes: LigneLibre[];
  /** Heures d'absence non rémunérées sur le mois. */
  heuresAbsence: CentiHeures;
  /** Heures d'arrêt pour maladie ou accident non professionnels, retenues sur le salaire. */
  heuresMaladie?: CentiHeures;
  /** Heures d'absence assimilée à du travail pour les congés (accident du travail, maternité…), retenues sur le salaire. */
  heuresAssimilees?: CentiHeures;
  /** Heures supplémentaires ou complémentaires du mois, par taux de majoration. */
  heuresMajorees?: HeuresMajorees[];
  /** Congés payés pris sur le mois. */
  conges?: PriseConges[];
  /** Compteurs de congés à la fin du mois précédent ; absents pour un premier bulletin. */
  congesAnterieurs?: Conges;
  /** Règles de décompte de la structure ; celles du code du travail à défaut. */
  reglesConges?: ReglesConges;
  /** Renseigné sur la dernière paie du salarié : solde des congés et indemnité de fin de contrat. */
  finDeContrat?: { cdd: boolean; indemniteFinContrat: boolean };
  /** Sommes non soumises ajoutées au net (remboursement de frais, de transport…). */
  remboursements: LigneLibre[];
  complementaireSante: ComplementaireSante | null;
  /** Taux de prélèvement à la source transmis par l'administration ; null = barème du taux neutre. */
  tauxImpot: Taux | null;
  cumulsAnterieurs: Cumuls;
}

export type CodeRubrique =
  | 'sante'
  | 'atmp'
  | 'retraite'
  | 'famille'
  | 'chomage'
  | 'apec'
  | 'autres_employeur'
  | 'conventionnelles'
  | 'csg_deductible'
  | 'csg_non_deductible'
  | 'allegements';

/** Cotisation élémentaire, telle que calculée (une par organisme et par nature). */
export interface Cotisation {
  code: string;
  rubrique: CodeRubrique;
  libelle: string;
  assiette: Centimes;
  tauxSalarial: Taux | null;
  montantSalarial: Centimes;
  tauxPatronal: Taux | null;
  montantPatronal: Centimes;
  /** Déductible du revenu imposable du salarié. */
  deductible: boolean;
}

/** Ligne du bulletin, conforme aux libellés du modèle réglementaire. */
export interface LigneBulletin {
  libelle: string;
  base: Centimes | null;
  tauxSalarial: Taux | null;
  montantSalarial: Centimes | null;
  montantPatronal: Centimes | null;
}

export interface Rubrique {
  code: CodeRubrique;
  libelle: string;
  lignes: LigneBulletin[];
}

export interface LigneRemuneration {
  libelle: string;
  /** Nombre d'heures, le cas échéant. */
  quantite: CentiHeures | null;
  /** Taux horaire en dix-millièmes d'euro, le cas échéant. */
  tauxHoraire: number | null;
  montant: Centimes;
}

export interface ResultatPaie {
  periode: Periode;
  /** Identifiant du barème appliqué, pour la traçabilité. */
  bareme: string;
  remuneration: LigneRemuneration[];
  brut: Centimes;
  heuresRemunerees: CentiHeures;
  plafond: Centimes;
  cotisations: Cotisation[];
  rubriques: Rubrique[];
  /** Totaux des cotisations et contributions obligatoires, avant exonérations. */
  totalSalarial: Centimes;
  totalPatronal: Centimes;
  netSocial: Centimes;
  remboursements: LigneLibre[];
  netAvantImpot: Centimes;
  netImposable: Centimes;
  /** `personnalise` est faux quand le barème du taux neutre a été appliqué. */
  impot: { base: Centimes; taux: Taux; montant: Centimes; personnalise: boolean };
  netAPayer: Centimes;
  /** Montant positif des allègements de cotisations patronales. */
  allegements: Centimes;
  /**
   * Effets des heures supplémentaires ou complémentaires du mois ; absent s'il n'y en a pas
   * et sur les bulletins antérieurs à leur prise en charge.
   */
  heuresMajorees?: {
    heures: CentiHeures;
    remuneration: Centimes;
    /** Réduction de cotisations salariales, montant positif. */
    reductionSalariale: Centimes;
    /** Déduction forfaitaire patronale, montant positif. */
    deductionPatronale: Centimes;
    /** Part de la rémunération exonérée d'impôt sur le revenu, nette de CSG déductible. */
    netExonere: Centimes;
  };
  totalVerseEmployeur: Centimes;
  cumuls: Cumuls;
  /** Compteurs de congés en fin de mois et indemnités du mois ; absent des bulletins plus anciens. */
  conges?: {
    compteurs: Conges;
    indemnites: IndemniteConges[];
    solde?: SoldeFinContrat;
    /** Unité de décompte appliquée ; absente des premiers bulletins, alors en jours ouvrables. */
    unite?: ReglesConges['unite'];
  };
  avertissements: string[];
}
