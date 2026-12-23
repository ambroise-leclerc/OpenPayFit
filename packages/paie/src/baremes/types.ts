import type { Centimes, CentiHeures, Taux } from '../montants';
import type { Periode } from '../periode';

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

  /**
   * Grille du taux neutre de prélèvement à la source (métropole, base mensuelle) :
   * le taux s'applique tant que le net imposable est strictement inférieur à `jusqua`.
   */
  tauxNeutre: ReadonlyArray<{ jusqua: Centimes; taux: Taux }>;
}
