import { describe, expect, it } from 'vitest';
import { baremePour } from './baremes';
import { calculerPaie, coefficientReductionGenerale, tauxNeutre } from './moteur';
import type { Cotisation, EntreePaie } from './types';
import { CUMULS_VIDES } from './types';

const SMIC_ANNUEL = 2_187_640;
const SMIC_MENSUEL = 182_303;
const bareme = baremePour('2026-01');
const petit = { effectif: 'moins_11', tauxAtmp: 1_200 } as const;
const grand = { effectif: '50_et_plus', tauxAtmp: 1_200 } as const;

function entree(modifications: Partial<EntreePaie> = {}): EntreePaie {
  return {
    periode: '2026-01',
    employeur: { ...petit, assujettiTaxeApprentissage: true, tauxVersementMobilite: 0 },
    statut: 'non_cadre',
    heuresMensuelles: 15_167,
    salaireBase: SMIC_MENSUEL,
    primes: [],
    heuresAbsence: 0,
    remboursements: [],
    complementaireSante: null,
    tauxImpot: 0,
    cumulsAnterieurs: CUMULS_VIDES,
    ...modifications,
  };
}

const ligne = (cotisations: Cotisation[], code: string) => cotisations.find((c) => c.code === code);

describe('rémunération brute', () => {
  it('PAIE-BRU-001 : additionne le salaire de base et les primes', () => {
    const paie = calculerPaie(entree({ primes: [{ libelle: 'Prime', montant: 10_000 }] }));
    expect(paie.brut).toBe(SMIC_MENSUEL + 10_000);
  });

  it('PAIE-BRU-002 : retient les absences au prorata des heures du contrat', () => {
    const paie = calculerPaie(entree({ salaireBase: 303_340, heuresAbsence: 1_517 }));
    expect(paie.remuneration[1]).toMatchObject({
      libelle: 'Absence non rémunérée',
      montant: -30_340,
    });
    expect(paie.brut).toBe(273_000);
    expect(paie.heuresRemunerees).toBe(13_650);
  });

  it('PAIE-BRU-003 : refuse une saisie incohérente', () => {
    expect(() => calculerPaie(entree({ heuresAbsence: 20_000 }))).toThrow(/absence/);
    expect(() => calculerPaie(entree({ heuresMensuelles: 0 }))).toThrow(/durée/);
  });
});

describe('cotisations', () => {
  it('PAIE-COT-001 : applique les taux du régime général à un salarié au Smic', () => {
    const { cotisations } = calculerPaie(entree());
    expect(ligne(cotisations, 'maladie')).toMatchObject({
      assiette: SMIC_MENSUEL,
      montantPatronal: 23_699,
    });
    expect(ligne(cotisations, 'vieillesse_plafonnee')).toMatchObject({
      montantSalarial: 12_579,
      montantPatronal: 15_587,
    });
    expect(ligne(cotisations, 'vieillesse_deplafonnee')).toMatchObject({
      montantSalarial: 729,
      montantPatronal: 3_847,
    });
    expect(ligne(cotisations, 'retraite_t1')).toMatchObject({
      montantSalarial: 5_743,
      montantPatronal: 8_605,
    });
    expect(ligne(cotisations, 'ceg_t1')).toMatchObject({
      montantSalarial: 1_568,
      montantPatronal: 2_352,
    });
    expect(ligne(cotisations, 'famille')?.montantPatronal).toBe(9_571);
    expect(ligne(cotisations, 'chomage')?.montantPatronal).toBe(7_292);
    expect(ligne(cotisations, 'ags')?.montantPatronal).toBe(456);
    expect(ligne(cotisations, 'atmp')?.montantPatronal).toBe(2_188);
  });

  it('PAIE-COT-002 : sous le plafond, ni tranche 2 ni contribution d’équilibre technique', () => {
    const { cotisations } = calculerPaie(entree());
    expect(ligne(cotisations, 'retraite_t2')).toBeUndefined();
    expect(ligne(cotisations, 'cet_t1')).toBeUndefined();
  });

  it('PAIE-COT-003 : au-dessus du plafond, découpe en tranches et ajoute la CET', () => {
    const { cotisations } = calculerPaie(entree({ salaireBase: 500_000 }));
    expect(ligne(cotisations, 'vieillesse_plafonnee')?.assiette).toBe(400_500);
    expect(ligne(cotisations, 'retraite_t2')).toMatchObject({
      assiette: 99_500,
      montantSalarial: 8_597,
    });
    expect(ligne(cotisations, 'cet_t1')).toMatchObject({ assiette: 400_500, montantSalarial: 561 });
    expect(ligne(cotisations, 'cet_t2')?.assiette).toBe(99_500);
    expect(ligne(cotisations, 'fnal')?.assiette).toBe(400_500);
  });

  it('PAIE-COT-004 : les cadres cotisent à l’Apec et à la prévoyance minimale', () => {
    const paie = calculerPaie(entree({ statut: 'cadre', salaireBase: 350_000 }));
    expect(ligne(paie.cotisations, 'apec')).toMatchObject({
      montantSalarial: 84,
      montantPatronal: 126,
    });
    expect(ligne(paie.cotisations, 'prevoyance_cadre')?.montantPatronal).toBe(5_250);
    expect(paie.avertissements.join()).toMatch(/Prévoyance cadre/);
  });

  it('PAIE-COT-005 : les charges patronales dépendent de l’effectif et des assujettissements', () => {
    const base = entree();
    const moinsDe11 = calculerPaie(base).cotisations;
    const plusDe50 = calculerPaie({
      ...base,
      employeur: { ...grand, assujettiTaxeApprentissage: false, tauxVersementMobilite: 2_000 },
    }).cotisations;
    expect(ligne(moinsDe11, 'formation')?.tauxPatronal).toBe(550);
    expect(ligne(moinsDe11, 'fnal')?.tauxPatronal).toBe(100);
    expect(ligne(moinsDe11, 'taxe_apprentissage')?.montantPatronal).toBe(1_076);
    expect(ligne(plusDe50, 'formation')?.tauxPatronal).toBe(1_000);
    expect(ligne(plusDe50, 'fnal')?.tauxPatronal).toBe(500);
    expect(ligne(plusDe50, 'taxe_apprentissage')).toBeUndefined();
    expect(ligne(plusDe50, 'versement_mobilite')?.montantPatronal).toBe(3_646);
  });

  it('PAIE-CSG-001 : assiette abattue de 1,75 %, majorée de la part patronale de mutuelle', () => {
    const sans = calculerPaie(entree()).cotisations;
    const avec = calculerPaie(
      entree({ complementaireSante: { partSalariale: 2_000, partPatronale: 3_000 } }),
    ).cotisations;
    expect(ligne(sans, 'csg_deductible')).toMatchObject({
      assiette: 179_113,
      montantSalarial: 12_180,
    });
    expect(ligne(sans, 'csg_non_deductible')?.montantSalarial).toBe(4_299);
    expect(ligne(sans, 'crds')?.montantSalarial).toBe(896);
    expect(ligne(avec, 'csg_deductible')?.assiette).toBe(182_113);
  });

  it('PAIE-COT-006 : le forfait social sur la mutuelle n’est dû qu’à partir de 11 salariés', () => {
    const sante = { partSalariale: 2_000, partPatronale: 3_000 };
    const base = entree({ complementaireSante: sante });
    expect(ligne(calculerPaie(base).cotisations, 'forfait_social')).toBeUndefined();
    const moyen = calculerPaie({
      ...base,
      employeur: { ...base.employeur, effectif: 'de_11_a_49' },
    });
    expect(ligne(moyen.cotisations, 'forfait_social')?.montantPatronal).toBe(240);
  });
});

describe('régularisation progressive', () => {
  it('PAIE-TRA-001 : une prime ponctuelle est rattrapée par le plafond cumulé des mois suivants', () => {
    const janvier = calculerPaie(
      entree({ salaireBase: 300_000, primes: [{ libelle: 'Prime', montant: 300_000 }] }),
    );
    expect(ligne(janvier.cotisations, 'vieillesse_plafonnee')?.assiette).toBe(400_500);
    expect(ligne(janvier.cotisations, 'retraite_t2')?.assiette).toBe(199_500);

    const fevrier = calculerPaie(
      entree({ periode: '2026-02', salaireBase: 300_000, cumulsAnterieurs: janvier.cumuls }),
    );
    // Cumul : 9 000 € de brut pour 8 010 € de plafond ; la tranche 1 récupère le plafond inutilisé.
    expect(ligne(fevrier.cotisations, 'vieillesse_plafonnee')?.assiette).toBe(400_500);
    expect(ligne(fevrier.cotisations, 'retraite_t2')?.assiette).toBe(-100_500);
    expect(fevrier.cumuls).toMatchObject({ brut: 900_000, plafond: 801_000 });
  });

  it('PAIE-PLA-001 : le plafond est réduit à proportion de la durée rémunérée', () => {
    expect(calculerPaie(entree({ heuresMensuelles: 7_584, salaireBase: 150_000 })).plafond).toBe(
      200_263,
    );
    expect(calculerPaie(entree({ heuresMensuelles: 16_900, salaireBase: 300_000 })).plafond).toBe(
      400_500,
    );
  });
});

describe('réduction générale dégressive', () => {
  it('PAIE-RGD-001 : retrouve les coefficients des exemples officiels', () => {
    expect(coefficientReductionGenerale(bareme, petit, SMIC_ANNUEL, SMIC_ANNUEL)).toBe(0.3981);
    expect(coefficientReductionGenerale(bareme, grand, SMIC_ANNUEL, SMIC_ANNUEL)).toBe(0.4021);
    expect(coefficientReductionGenerale(bareme, petit, SMIC_ANNUEL, 4_200_000)).toBe(0.0611);
    expect(coefficientReductionGenerale(bareme, grand, SMIC_ANNUEL, 4_200_000)).toBe(0.0615);
    expect(
      coefficientReductionGenerale(bareme, petit, SMIC_ANNUEL, Math.round(SMIC_ANNUEL * 1.3)),
    ).toBe(0.1998);
  });

  it('PAIE-RGD-001 : s’annule à partir de trois Smic et reste plancher juste en dessous', () => {
    expect(coefficientReductionGenerale(bareme, petit, SMIC_ANNUEL, 3 * SMIC_ANNUEL)).toBe(0);
    expect(coefficientReductionGenerale(bareme, petit, SMIC_ANNUEL, 3 * SMIC_ANNUEL - 100)).toBe(
      0.02,
    );
  });

  it('PAIE-RGD-002 : réduit le coefficient quand le taux AT/MP est inférieur à la part couverte', () => {
    const faible = { effectif: 'moins_11', tauxAtmp: 300 } as const;
    expect(coefficientReductionGenerale(bareme, faible, SMIC_ANNUEL, SMIC_ANNUEL)).toBe(0.3962);
  });

  it('PAIE-RGD-003 : au Smic toute l’année, la réduction atteint le montant annuel officiel', () => {
    let cumuls = CUMULS_VIDES;
    const mensuelles: number[] = [];
    for (let mois = 1; mois <= 12; mois++) {
      const periode = `2026-${String(mois).padStart(2, '0')}`;
      const paie = calculerPaie(entree({ periode, cumulsAnterieurs: cumuls }));
      mensuelles.push(paie.allegements);
      cumuls = paie.cumuls;
    }
    expect(mensuelles[0]).toBe(72_575);
    // 8 708,99 € par an selon service-public.fr ; l'écart vient de l'arrondi du Smic mensuel.
    expect(Math.abs(cumuls.reductionGenerale - 870_899)).toBeLessThan(100);
  });

  it('PAIE-RGD-004 : une prime de fin d’année régularise la réduction déjà accordée', () => {
    const janvier = calculerPaie(entree());
    const fevrier = calculerPaie(
      entree({
        periode: '2026-02',
        primes: [{ libelle: 'Prime', montant: 800_000 }],
        cumulsAnterieurs: janvier.cumuls,
      }),
    );
    expect(fevrier.allegements).toBeLessThan(0);
    expect(fevrier.cumuls.reductionGenerale).toBe(janvier.allegements + fevrier.allegements);
  });
});

describe('nets et impôt', () => {
  it('PAIE-NET-001 : le net d’un Smic à temps plein', () => {
    const paie = calculerPaie(entree());
    expect(paie.totalSalarial).toBe(37_994);
    expect(paie.netSocial).toBe(144_309);
    expect(paie.netAPayer).toBe(144_309);
  });

  it('PAIE-NET-002 : le net imposable réintègre la CSG/CRDS non déductible et la mutuelle patronale', () => {
    const paie = calculerPaie(
      entree({ complementaireSante: { partSalariale: 2_000, partPatronale: 3_000 } }),
    );
    const nonDeductible = paie.cotisations
      .filter((c) => !c.deductible)
      .reduce((total, c) => total + c.montantSalarial, 0);
    expect(paie.netImposable).toBe(paie.netSocial + nonDeductible + 3_000);
  });

  it('PAIE-NET-003 : les remboursements s’ajoutent au net sans entrer dans le net social', () => {
    const paie = calculerPaie(
      entree({ remboursements: [{ libelle: 'Frais de transports', montant: 4_410 }] }),
    );
    expect(paie.netSocial).toBe(144_309);
    expect(paie.netAvantImpot).toBe(148_719);
  });

  it('PAIE-NET-004 : le total versé par l’employeur déduit les allègements', () => {
    const paie = calculerPaie(entree());
    expect(paie.totalVerseEmployeur).toBe(paie.brut + paie.totalPatronal - paie.allegements);
    expect(paie.allegements).toBe(72_575);
  });

  it('PAIE-PAS-001 : applique le taux personnalisé transmis par l’administration', () => {
    const paie = calculerPaie(entree({ salaireBase: 300_000, tauxImpot: 5_000 }));
    expect(paie.impot).toMatchObject({ taux: 5_000, personnalise: true });
    expect(paie.impot.montant).toBe(Math.round(paie.netImposable * 0.05));
    expect(paie.netAPayer).toBe(paie.netAvantImpot - paie.impot.montant);
    expect(paie.cumuls.impot).toBe(paie.impot.montant);
  });

  it('PAIE-PAS-002 : à défaut, applique la grille du taux neutre en vigueur', () => {
    expect(tauxNeutre(bareme, 161_999)).toBe(0);
    expect(tauxNeutre(bareme, 162_000)).toBe(500);
    expect(tauxNeutre(baremePour('2026-05'), 162_000)).toBe(0);
    expect(tauxNeutre(bareme, 6_000_000)).toBe(43_000);

    const paie = calculerPaie(entree({ salaireBase: 300_000, tauxImpot: null }));
    expect(paie.impot).toMatchObject({ taux: 5_300, personnalise: false });
    expect(paie.avertissements.join()).toMatch(/taux neutre/);
  });
});

describe('barèmes', () => {
  it('PAIE-BAR-001 : choisit le barème en vigueur pour la période', () => {
    expect(baremePour('2026-04').id).toBe('2026-01');
    expect(baremePour('2026-06').smicHoraire).toBe(1_231);
    expect(baremePour('2026-12').smicHoraire).toBe(1_251);
    expect(baremePour('2027-03').id).toBe('2027-01');
    expect(() => baremePour('2025-12')).toThrow(/Aucun barème/);
  });

  it('PAIE-BAR-002 : la réduction générale garde le Smic du 1er janvier malgré les revalorisations', () => {
    expect(baremePour('2026-12').smicReductionGenerale).toBe(1_202);
    const paie = calculerPaie(entree({ periode: '2026-12' }));
    expect(paie.allegements).toBe(72_575);
    expect(paie.avertissements.join()).toMatch(/inférieure au Smic/);
  });
});

describe('présentation du bulletin', () => {
  it('BUL-RUB-001 : suit l’ordre et les regroupements du modèle réglementaire', () => {
    const paie = calculerPaie(entree({ statut: 'cadre', salaireBase: 500_000 }));
    expect(paie.rubriques.map((r) => r.code)).toEqual([
      'sante',
      'atmp',
      'retraite',
      'famille',
      'chomage',
      'apec',
      'autres_employeur',
      'conventionnelles',
      'csg_deductible',
      'csg_non_deductible',
    ]);
    const retraite = paie.rubriques.find((r) => r.code === 'retraite')!;
    expect(retraite.lignes.map((l) => l.libelle)).toEqual([
      'Sécurité Sociale Vieillesse plafonnée',
      'Sécurité Sociale Vieillesse déplafonnée',
      'Retraite complémentaire, CEG et CET T1',
      'Retraite complémentaire, CEG et CET T2',
    ]);
    // 3,15 + 0,86 + 0,14 : retraite, CEG et CET sont fondues en une ligne.
    expect(retraite.lignes[2]).toMatchObject({ base: 400_500, tauxSalarial: 4_150 });
    const csg = paie.rubriques.find((r) => r.code === 'csg_non_deductible')!;
    expect(csg.lignes[0]?.tauxSalarial).toBe(2_900);
    const autres = paie.rubriques.find((r) => r.code === 'autres_employeur')!;
    expect(autres.lignes).toHaveLength(1);
    expect(autres.lignes[0]).toMatchObject({ base: null, montantSalarial: null });
  });
});

describe('heures supplémentaires et complémentaires', () => {
  // 2 000 € pour 151,67 h : 13,1865 € de l'heure ; 8 h à 25 % = 131,87 €.
  const huitHeures = {
    salaireBase: 200_000,
    heuresMajorees: [{ heures: 800, majoration: 25_000 }],
  };

  it('PAIE-HSU-001 : rémunère les heures au taux horaire du salaire de base, majoré', () => {
    const paie = calculerPaie(entree(huitHeures));
    expect(paie.remuneration[1]).toMatchObject({
      libelle: 'Heures supplémentaires majorées à 25 %',
      quantite: 800,
      tauxHoraire: 164_832,
      montant: 13_187,
    });
    expect(paie.brut).toBe(213_187);
    expect(paie.heuresMajorees).toMatchObject({ heures: 800, remuneration: 13_187 });
    expect(() =>
      calculerPaie(entree({ heuresMajorees: [{ heures: 800, majoration: 5_000 }] })),
    ).toThrow(/majoration/);
    expect(calculerPaie(entree()).heuresMajorees).toBeUndefined();
  });

  it('PAIE-HSU-002 : chaque heure majorée ajoute une heure de Smic à la réduction générale, sans la majoration', () => {
    const paie = calculerPaie(entree(huitHeures));
    // 1 823,03 € + 8 × 12,02 €
    expect(paie.cumuls.smic).toBe(SMIC_MENSUEL + 9_616);
    // Temps partiel de 86,67 h avec 5 h complémentaires : le plafond suit les heures payées.
    const partiel = calculerPaie(
      entree({
        heuresMensuelles: 8_667,
        salaireBase: 110_000,
        heuresMajorees: [{ heures: 500, majoration: 10_000 }],
      }),
    );
    expect(partiel.remuneration[1]!.libelle).toBe('Heures complémentaires majorées à 10 %');
    expect(partiel.plafond).toBe(Math.round((400_500 * 9_167) / 15_167));
  });

  it('PAIE-HSU-003 : réduit les cotisations salariales de 11,31 % de la rémunération des heures', () => {
    const paie = calculerPaie(entree(huitHeures));
    // 131,87 € × 11,31 % = 14,91 €
    expect(paie.heuresMajorees!.reductionSalariale).toBe(1_491);
    expect(ligne(paie.cotisations, 'reduction_heures')).toMatchObject({
      rubrique: 'allegements',
      montantSalarial: -1_491,
    });
    // Le total des cotisations reste affiché avant exonération ; le net en bénéficie.
    expect(paie.netSocial).toBe(paie.brut - paie.totalSalarial + 1_491);
    expect(paie.netAvantImpot).toBe(paie.netSocial);
  });

  it('PAIE-HSU-004 : déduit 1,50 € ou 0,50 € par heure supplémentaire des cotisations patronales, selon l’effectif', () => {
    const pour = (employeur: Partial<EntreePaie['employeur']>, modifications = {}) =>
      calculerPaie(
        entree({
          ...huitHeures,
          ...modifications,
          employeur: { ...entree().employeur, ...employeur },
        }),
      );
    const moinsDe11 = pour({});
    expect(moinsDe11.heuresMajorees!.deductionPatronale).toBe(1_200);
    expect(pour({ effectif: '50_et_plus' }).heuresMajorees!.deductionPatronale).toBe(400);
    expect(pour({ effectif: 'de_11_a_49' }).heuresMajorees!.deductionPatronale).toBe(400);
    expect(
      pour({ effectif: 'de_11_a_49', moinsDe20Salaries: true }).heuresMajorees!.deductionPatronale,
    ).toBe(1_200);
    // Elle s'ajoute à la réduction générale dans les allègements.
    const reductionGenerale = -ligne(moinsDe11.cotisations, 'reduction_generale')!.montantPatronal;
    expect(moinsDe11.allegements).toBe(reductionGenerale + 1_200);
    expect(moinsDe11.totalVerseEmployeur).toBe(
      moinsDe11.brut + moinsDe11.totalPatronal - moinsDe11.allegements,
    );
    // Les heures complémentaires d'un temps partiel n'y ouvrent pas droit.
    const partiel = pour({}, { heuresMensuelles: 8_667, salaireBase: 110_000 });
    expect(partiel.heuresMajorees!.deductionPatronale).toBe(0);
    expect(partiel.heuresMajorees!.reductionSalariale).toBeGreaterThan(0);
  });

  it('PAIE-HSU-005 : exonère les heures d’impôt sur le revenu et rend leur CSG non déductible', () => {
    const avecHeures = calculerPaie(entree(huitHeures));
    const avecPrime = calculerPaie(
      entree({ salaireBase: 200_000, primes: [{ libelle: 'Prime', montant: 13_187 }] }),
    );
    // Assiette de CSG des heures : 131,87 € × 98,25 % = 129,56 € ; CSG déductible : 8,81 €.
    expect(ligne(avecHeures.cotisations, 'csg_heures')).toMatchObject({
      assiette: 12_956,
      tauxSalarial: 9_700,
      montantSalarial: 1_257,
      deductible: false,
    });
    expect(ligne(avecHeures.cotisations, 'csg_deductible')!.assiette).toBe(209_456 - 12_956);
    expect(avecHeures.heuresMajorees!.netExonere).toBe(13_187 - 881);
    // Méthode de l'administration : net imposable habituel, réduction salariale comprise,
    // moins le brut des heures, plus leur CSG déductible.
    expect(avecHeures.netImposable).toBe(avecPrime.netImposable + 1_491 - 13_187 + 881);
    expect(avecHeures.cumuls.heuresExonerees).toBe(13_187);
  });

  it('PAIE-HSU-006 : au-delà de 8 037 € bruts dans l’année, les heures redeviennent imposables', () => {
    const paie = calculerPaie(
      entree({
        ...huitHeures,
        cumulsAnterieurs: { ...CUMULS_VIDES, heuresExonerees: 800_000 },
      }),
    );
    expect(paie.cumuls.heuresExonerees).toBe(803_700);
    expect(ligne(paie.cotisations, 'csg_heures')!.assiette).toBe(Math.round(3_700 * 0.9825));
    expect(paie.avertissements.join(' ')).toMatch(/plafond annuel d’exonération/);
    // La réduction de cotisations, elle, n'est pas plafonnée par ce seuil fiscal.
    expect(paie.heuresMajorees!.reductionSalariale).toBe(1_491);
  });
});

describe('barème 2027', () => {
  it('PAIE-BAR-004 : applique en 2027 le plafond de 4 075 € et signale les valeurs reconduites', () => {
    const bareme2027 = baremePour('2027-01');
    expect(bareme2027.plafondMensuel).toBe(407_500);
    expect(bareme2027.smicHoraire).toBe(1_251);
    expect(bareme2027.retraiteComplementaire).toEqual(baremePour('2026-12').retraiteComplementaire);
    expect(bareme2027.tauxNeutre).toEqual(baremePour('2026-05').tauxNeutre);
    const paie = calculerPaie(entree({ periode: '2027-01', salaireBase: 500_000 }));
    expect(paie.plafond).toBe(407_500);
    expect(ligne(paie.cotisations, 'vieillesse_plafonnee')!.assiette).toBe(407_500);
    expect(paie.avertissements.join(' ')).toMatch(/Barème 2027 provisoire/);
    expect(calculerPaie(entree({ periode: '2026-12' })).avertissements.join(' ')).not.toMatch(
      /provisoire/,
    );
  });

  it('PAIE-NET-005 : à partir de 2027, le net social ajoute la part patronale de protection complémentaire', () => {
    const mutuelle = { partSalariale: 2_500, partPatronale: 3_000 };
    const pour = (periode: EntreePaie['periode'], statut: EntreePaie['statut'] = 'non_cadre') =>
      calculerPaie(
        entree({ periode, statut, salaireBase: 300_000, complementaireSante: mutuelle }),
      );
    const avant = pour('2026-12');
    expect(avant.netSocial).toBe(avant.brut - avant.totalSalarial);
    const apres = pour('2027-01');
    expect(apres.netSocial).toBe(apres.brut - apres.totalSalarial + 3_000);
    // Le net à payer ne dépend pas de ce changement de définition.
    expect(apres.netAvantImpot).toBe(apres.brut - apres.totalSalarial);
    // Pour un cadre s'ajoute la prévoyance patronale : 1,50 % de 3 000 €.
    const cadre = pour('2027-01', 'cadre');
    expect(cadre.netSocial).toBe(cadre.brut - cadre.totalSalarial + 3_000 + 4_500);
  });
});
