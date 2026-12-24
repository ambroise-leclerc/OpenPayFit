import type { Centimes, CentiHeures, Taux } from '../montants';
import type { Periode } from '../periode';

/** Paramètres des congés dans une unité de décompte. */
export interface UniteConges {
  acquisitionMensuelle: number;
  /** Acquisition d'un mois entier d'arrêt maladie non professionnel. */
  acquisitionMaladie: number;
  plafondAnnuel: number;
  /** Plafond des jours acquis pendant la maladie, par période de référence. */
  plafondMaladie: number;
  /** Nombre moyen de jours d'un mois, pour valoriser un jour de congé au maintien. */
  joursParMois: number;
  /** Durée du congé principal, hors cinquième semaine. */
  congePrincipal: number;
  /** Jours supplémentaires selon les jours du congé principal pris hors période légale. */
  fractionnement: ReadonlyArray<{ aPartirDe: number; jours: number }>;
}

interface Parts {
  salarie: Taux;
  employeur: Taux;
}

/**
 * Ensemble daté des paramètres légaux. Un barème s'applique de `debut` (inclus)
 * jusqu'au début du barème suivant. Chaque valeur est justifiée dans `sources`
 * et dans la spécification SPEC-0002.
 */
export interface Bareme {
  id: string;
  debut: Periode;
  sources: string[];
  /**
   * Renseigné quand une partie des valeurs est reconduite faute de texte publié :
   * le message est repris en avertissement sur chaque paie calculée avec ce barème.
   */
  provisoire?: string;

  plafondMensuel: Centimes;
  smicHoraire: Centimes;
  /** Smic horaire retenu pour la réduction générale (figé au 1er janvier en 2026). */
  smicReductionGenerale: Centimes;
  dureeLegaleMensuelle: CentiHeures;

  maladie: Parts;
  vieillessePlafonnee: Parts;
  vieillesseDeplafonnee: Parts;
  famille: Parts;
  csa: Taux;
  fnal: { moinsDe50: Taux; aPartirDe50: Taux };
  dialogueSocial: Taux;
  chomage: Parts;
  ags: Taux;
  apec: Parts;

  retraiteComplementaire: { tranche1: Parts; tranche2: Parts };
  ceg: { tranche1: Parts; tranche2: Parts };
  cet: Parts;
  prevoyanceCadre: Taux;

  csgDeductible: Taux;
  csgNonDeductible: Taux;
  crds: Taux;
  /** Part de l'assiette retenue après abattement pour frais professionnels (98,25 %). */
  assietteCsg: Taux;

  formation: { moinsDe11: Taux; aPartirDe11: Taux };
  taxeApprentissage: Taux;
  forfaitSocialPrevoyance: Taux;

  reductionGenerale: {
    tMin: number;
    tDelta: { fnalReduit: number; fnalPlein: number };
    puissance: number;
    /** Plafond d'éligibilité, en multiple du Smic. */
    seuilSmic: number;
    /** Part maximale du taux AT/MP couverte par la réduction. */
    plafondAtmp: Taux;
  };

  /** Vrai à partir de 2027 : le montant net social ajoute la part patronale de protection complémentaire. */
  netSocialAvecProtectionComplementaire: boolean;

  heuresSupplementaires: {
    /** Taux maximal de la réduction de cotisations salariales (CSS L. 241-17). */
    reductionSalarialeMax: Taux;
    /** Déduction forfaitaire patronale par heure supplémentaire (CSS L. 241-18). */
    deductionPatronale: { moinsDe20: Centimes; aPartirDe20: Centimes };
    /** Plafond annuel d'exonération d'impôt, exprimé en rémunération brute (CGI art. 81 quater). */
    plafondExonerationBrut: Centimes;
  };

  /** Congés payés, en centièmes de jour (C. trav. L. 3141-3 et suivants). */
  conges: {
    ouvrables: UniteConges;
    ouvres: UniteConges;
    /** Part de la rémunération de référence due au titre de la règle du dixième. */
    dixieme: Taux;
    /** Part du salaire d'un arrêt maladie reconstituée dans l'assiette du dixième. */
    reconstitutionMaladie: Taux;
    fractionnement: { moisAttribution: number };
    /** Indemnité de fin de contrat à durée déterminée, en part de la rémunération totale. */
    indemniteFinContrat: Taux;
  };

  /**
   * Grille du taux neutre de prélèvement à la source (métropole, base mensuelle) :
   * le taux s'applique tant que le net imposable est strictement inférieur à `jusqua`.
   */
  tauxNeutre: ReadonlyArray<{ jusqua: Centimes; taux: Taux }>;
}
