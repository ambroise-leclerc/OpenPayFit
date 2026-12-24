import type { Bareme } from './types';

const URSSAF = 'https://www.urssaf.fr/accueil/outils-documentation/taux-baremes';
const BOSS = 'https://boss.gouv.fr/portail/accueil';

/** Construit la grille du taux neutre à partir des bornes supérieures (en euros) de chaque tranche. */
function grille(bornes: number[]): Bareme['tauxNeutre'] {
  const taux = [
    0, 500, 1_300, 2_100, 2_900, 3_500, 4_100, 5_300, 7_500, 9_900, 11_900, 13_800, 15_800, 17_900,
    20_000, 24_000, 28_000, 33_000, 38_000, 43_000,
  ];
  return taux.map((valeur, rang) => ({
    jusqua: rang < bornes.length ? bornes[rang]! * 100 : Number.MAX_SAFE_INTEGER,
    taux: valeur,
  }));
}

/**
 * Barème applicable aux périodes d'emploi à compter du 1er janvier 2026.
 * Valeurs relevées sur les sources officielles les 22 et 23 décembre 2026 (SPEC-0002, annexe).
 */
export const BAREME_2026_01: Bareme = {
  id: '2026-01',
  debut: '2026-01',
  sources: [
    `${URSSAF}/plafonds-securite-sociale.html`,
    `${URSSAF}/montant-smic.html`,
    `${URSSAF}/taux-cotisations-secteur-prive.html`,
    `${BOSS}/allegements-et-exonerations/allegements-generaux.html`,
    `${BOSS}/regles-dassujettissement/formationpro-apprentissage.html`,
    'https://www.service-public.gouv.fr/particuliers/vosdroits/F2302',
    'https://bofip.impots.gouv.fr/bofip/11255-PGP.html',
  ],

  plafondMensuel: 400_500,
  smicHoraire: 1_202,
  smicReductionGenerale: 1_202,
  dureeLegaleMensuelle: 15_167,

  maladie: { salarie: 0, employeur: 13_000 },
  vieillessePlafonnee: { salarie: 6_900, employeur: 8_550 },
  vieillesseDeplafonnee: { salarie: 400, employeur: 2_110 },
  famille: { salarie: 0, employeur: 5_250 },
  csa: 300,
  fnal: { moinsDe50: 100, aPartirDe50: 500 },
  dialogueSocial: 16,
  chomage: { salarie: 0, employeur: 4_000 },
  ags: 250,
  apec: { salarie: 24, employeur: 36 },

  retraiteComplementaire: {
    tranche1: { salarie: 3_150, employeur: 4_720 },
    tranche2: { salarie: 8_640, employeur: 12_950 },
  },
  ceg: {
    tranche1: { salarie: 860, employeur: 1_290 },
    tranche2: { salarie: 1_080, employeur: 1_620 },
  },
  cet: { salarie: 140, employeur: 210 },
  prevoyanceCadre: 1_500,

  csgDeductible: 6_800,
  csgNonDeductible: 2_400,
  crds: 500,
  assietteCsg: 98_250,

  formation: { moinsDe11: 550, aPartirDe11: 1_000 },
  // Part principale, versée chaque mois ; le solde annuel de 0,09 % n'est pas porté au bulletin.
  taxeApprentissage: 590,
  forfaitSocialPrevoyance: 8_000,

  reductionGenerale: {
    tMin: 0.02,
    tDelta: { fnalReduit: 0.3781, fnalPlein: 0.3821 },
    puissance: 1.75,
    seuilSmic: 3,
    plafondAtmp: 490,
  },

  netSocialAvecProtectionComplementaire: false,
  heuresSupplementaires: {
    reductionSalarialeMax: 11_310,
    deductionPatronale: { moinsDe20: 150, aPartirDe20: 50 },
    plafondExonerationBrut: 803_700,
  },

  conges: {
    ouvrables: {
      acquisitionMensuelle: 250,
      acquisitionMaladie: 200,
      plafondAnnuel: 3_000,
      plafondMaladie: 2_400,
      // 6 jours × 52 semaines / 12 mois
      joursParMois: 2_600,
      congePrincipal: 2_400,
      fractionnement: [
        { aPartirDe: 600, jours: 200 },
        { aPartirDe: 300, jours: 100 },
      ],
    },
    // Équivalents en jours ouvrés : cinq sixièmes des valeurs en jours ouvrables.
    ouvres: {
      acquisitionMensuelle: 208,
      acquisitionMaladie: 167,
      plafondAnnuel: 2_500,
      plafondMaladie: 2_000,
      joursParMois: 2_167,
      congePrincipal: 2_000,
      fractionnement: [
        { aPartirDe: 500, jours: 200 },
        { aPartirDe: 250, jours: 100 },
      ],
    },
    dixieme: 10_000,
    reconstitutionMaladie: 80_000,
    fractionnement: { moisAttribution: 11 },
    indemniteFinContrat: 10_000,
  },

  tauxNeutre: grille([
    1_620, 1_683, 1_791, 1_911, 2_042, 2_151, 2_294, 2_714, 3_107, 3_539, 3_983, 4_648, 5_574,
    6_974, 8_711, 12_091, 16_376, 25_706, 55_062,
  ]),
};

/** 1er mai 2026 : nouvelle grille du taux neutre (loi de finances pour 2026). */
export const BAREME_2026_05: Bareme = {
  ...BAREME_2026_01,
  id: '2026-05',
  debut: '2026-05',
  tauxNeutre: grille([
    1_635, 1_698, 1_807, 1_928, 2_060, 2_170, 2_315, 2_738, 3_135, 3_571, 4_019, 4_690, 5_624,
    7_037, 8_789, 12_200, 16_523, 25_937, 55_558,
  ]),
};

/** 1er juin 2026 : Smic à 12,31 € ; la réduction générale conserve le Smic du 1er janvier. */
export const BAREME_2026_06: Bareme = {
  ...BAREME_2026_05,
  id: '2026-06',
  debut: '2026-06',
  smicHoraire: 1_231,
};

/** 1er décembre 2026 : Smic à 12,51 €. */
export const BAREME_2026_12: Bareme = {
  ...BAREME_2026_06,
  id: '2026-12',
  debut: '2026-12',
  smicHoraire: 1_251,
};
