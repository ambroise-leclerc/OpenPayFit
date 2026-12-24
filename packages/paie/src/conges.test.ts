import { describe, expect, it } from 'vitest';
import { CONGES_VIDES } from './conges';
import type { Conges } from './conges';
import { calculerPaie } from './moteur';
import type { EntreePaie } from './types';
import { CUMULS_VIDES } from './types';

function entree(modifications: Partial<EntreePaie> = {}): EntreePaie {
  return {
    periode: '2026-08',
    employeur: {
      effectif: 'moins_11',
      tauxAtmp: 1_200,
      assujettiTaxeApprentissage: true,
      tauxVersementMobilite: 0,
    },
    statut: 'non_cadre',
    heuresMensuelles: 15_167,
    salaireBase: 260_000,
    primes: [],
    heuresAbsence: 0,
    remboursements: [],
    complementaireSante: null,
    tauxImpot: 0,
    cumulsAnterieurs: CUMULS_VIDES,
    ...modifications,
  };
}

const conges = (modifications: Partial<Conges>): Conges => ({ ...CONGES_VIDES, ...modifications });
/** Six jours ouvrables : du lundi 3 au samedi 8 août 2026. */
const SEMAINE = [{ debut: '2026-08-03', fin: '2026-08-08', jours: 600 }];

describe('congés payés', () => {
  it('PAIE-CPA-001 : chaque mois payé ouvre droit à 2,5 jours ouvrables, dans la limite de 30', () => {
    let compteurs: Conges | undefined;
    for (const periode of ['2026-06', '2026-07', '2026-08']) {
      compteurs = calculerPaie(entree({ periode, congesAnterieurs: compteurs })).conges!.compteurs;
    }
    expect(compteurs!.enCours).toEqual({ acquis: 750, pris: 0, brut: 780_000 });

    const presquePlein = conges({ enCours: { acquis: 2_900, pris: 0, brut: 0 } });
    expect(
      calculerPaie(entree({ congesAnterieurs: presquePlein })).conges!.compteurs.enCours.acquis,
    ).toBe(3_000);
    // Un mois sans aucune heure payée n'ouvre pas de droit.
    const sansSolde = calculerPaie(entree({ heuresAbsence: 15_167 }));
    expect(sansSolde.conges!.compteurs.enCours.acquis).toBe(0);
  });

  it('PAIE-CPA-002 : au 1er juin, les congés en cours d’acquisition deviennent acquis, arrondis au jour supérieur', () => {
    const fin = conges({
      precedente: { acquis: 3_000, pris: 2_400, brut: 3_000_000 },
      enCours: { acquis: 2_750, pris: 0, brut: 2_860_000 },
    });
    const mai = calculerPaie(entree({ periode: '2027-05', congesAnterieurs: fin })).conges!
      .compteurs;
    expect(mai.precedente.acquis).toBe(3_000);
    expect(mai.enCours.acquis).toBe(3_000);

    const juin = calculerPaie(entree({ periode: '2027-06', congesAnterieurs: fin })).conges!
      .compteurs;
    // 27,5 jours arrondis à 28 ; les 6 jours non pris de la période close sont reportés.
    expect(juin.precedente).toEqual({ acquis: 2_800, pris: 0, brut: 2_860_000 });
    expect(juin.reliquat).toBe(600);
    expect(juin.enCours).toEqual({ acquis: 250, pris: 0, brut: 260_000 });
    const avertissements = (periode: string) =>
      calculerPaie(entree({ periode, congesAnterieurs: fin })).avertissements.join(' ');
    expect(avertissements('2027-06')).toMatch(/6 jour\(s\) de congés de la période close/);
    expect(avertissements('2027-05')).not.toMatch(/période close/);
  });

  it('PAIE-CPA-003 : l’indemnité est la plus favorable du maintien de salaire et du dixième', () => {
    const avec = (brut: number) =>
      calculerPaie(
        entree({
          conges: SEMAINE,
          congesAnterieurs: conges({ precedente: { acquis: 3_000, pris: 0, brut } }),
        }),
      );
    // Maintien : 2 600 € × 6 / 26 = 600 €. Dixième de 24 000 € pour 6 jours sur 30 : 480 €.
    const maintien = avec(2_400_000);
    expect(maintien.conges!.indemnites[0]).toMatchObject({
      maintien: 60_000,
      dixieme: 48_000,
      montant: 60_000,
    });
    expect(maintien.brut).toBe(260_000);
    expect(maintien.remuneration.map((ligne) => [ligne.libelle, ligne.montant])).toEqual([
      ['Salaire de base', 260_000],
      ['Absence pour congés payés du 03/08 au 08/08 (6 j)', -60_000],
      ['Indemnité de congés payés du 03/08 au 08/08', 60_000],
    ]);
    // Dixième de 31 200 € pour 6 jours sur 30 : 624 €, plus favorable.
    const dixieme = avec(3_120_000);
    expect(dixieme.conges!.indemnites[0]!.montant).toBe(62_400);
    expect(dixieme.brut).toBe(262_400);
    expect(dixieme.avertissements.join(' ')).toMatch(/dixième/);
    // Les congés ne réduisent ni le plafond ni le Smic de référence : c'est du temps payé.
    expect(dixieme.plafond).toBe(400_500);
    expect(dixieme.heuresRemunerees).toBe(15_167);
  });

  it('PAIE-CPA-004 : les jours s’imputent sur le reliquat, puis les congés acquis, puis par anticipation', () => {
    const depart = conges({
      reliquat: 200,
      precedente: { acquis: 3_000, pris: 2_700, brut: 3_120_000 },
      enCours: { acquis: 500, pris: 0, brut: 520_000 },
    });
    const paie = calculerPaie(entree({ conges: SEMAINE, congesAnterieurs: depart }));
    const { compteurs, indemnites } = paie.conges!;
    expect(compteurs.reliquat).toBe(0);
    expect(compteurs.precedente.pris).toBe(3_000);
    expect(compteurs.enCours.pris).toBe(100);
    // Dixième : 2 jours au maintien (200 €) + 3 120 € × 3/30 (312 €) + 520 € × 1/5 (104 €).
    expect(indemnites[0]).toMatchObject({ maintien: 60_000, dixieme: 61_600, montant: 61_600 });
    expect(paie.avertissements.join(' ')).not.toMatch(/au-delà des droits/);

    const sansDroits = calculerPaie(entree({ conges: SEMAINE }));
    expect(sansDroits.avertissements.join(' ')).toMatch(/au-delà des droits : 6 jour/);
    expect(sansDroits.conges!.indemnites[0]!.montant).toBe(60_000);
    expect(() =>
      calculerPaie(entree({ conges: [{ debut: '2026-08-08', fin: '2026-08-03', jours: 600 }] })),
    ).toThrow(/congé/);
  });

  it('PAIE-CPA-007 : un arrêt maladie acquiert 2 jours par mois, 24 au plus par période, et entre pour 80 % dans le dixième', () => {
    const moisEntier = calculerPaie(entree({ heuresMaladie: 15_167 }));
    expect(moisEntier.remuneration[1]).toMatchObject({
      libelle: 'Absence pour maladie',
      montant: -260_000,
    });
    // Salaire retenu : 2 600 € ; reconstitué à 80 % dans l'assiette du dixième.
    expect(moisEntier.conges!.compteurs.enCours).toEqual({
      acquis: 200,
      pris: 0,
      brut: 208_000,
      acquisMaladie: 200,
    });
    // Demi-mois : 1,25 jour au titre du travail, 1 jour au titre de la maladie.
    const demiMois = calculerPaie(entree({ heuresMensuelles: 15_000, heuresMaladie: 7_500 }));
    expect(demiMois.conges!.compteurs.enCours).toEqual({
      acquis: 225,
      pris: 0,
      brut: 130_000 + 104_000,
      acquisMaladie: 100,
    });
    const auPlafond = conges({
      enCours: { acquis: 2_350, pris: 0, brut: 0, acquisMaladie: 2_350 },
    });
    expect(
      calculerPaie(entree({ heuresMaladie: 15_167, congesAnterieurs: auPlafond })).conges!.compteurs
        .enCours.acquis,
    ).toBe(2_400);
    // Accident du travail, maternité : acquisition entière, salaire reconstitué en totalité.
    const assimilee = calculerPaie(entree({ heuresAssimilees: 15_167 }));
    expect(assimilee.conges!.compteurs.enCours).toEqual({ acquis: 250, pris: 0, brut: 260_000 });
    expect(() => calculerPaie(entree({ heuresMaladie: 10_000, heuresAbsence: 10_000 }))).toThrow(
      /absence/,
    );
  });

  it('PAIE-CPA-008 : en jours ouvrés, 2,08 jours par mois, 25 par an, et un jour vaut 1/21,67 du salaire', () => {
    const ouvres = { unite: 'ouvres', moisDebutReference: 6, fractionnement: true } as const;
    const paie = calculerPaie(
      entree({
        reglesConges: ouvres,
        conges: [{ debut: '2026-08-03', fin: '2026-08-07', jours: 500 }],
        congesAnterieurs: conges({ precedente: { acquis: 2_500, pris: 0, brut: 0 } }),
      }),
    );
    // 2 600 € × 5 / 21,67 = 599,91 €
    expect(paie.conges!.indemnites[0]!.maintien).toBe(59_991);
    expect(paie.conges!.compteurs.enCours.acquis).toBe(208);
    const juin = calculerPaie(
      entree({
        periode: '2027-06',
        reglesConges: ouvres,
        congesAnterieurs: conges({ enCours: { acquis: 2_496, pris: 0, brut: 0 } }),
      }),
    );
    expect(juin.conges!.compteurs.precedente.acquis).toBe(2_500);
  });

  it('PAIE-CPA-009 : la période de référence s’ouvre au mois fixé par la structure', () => {
    const civile = { unite: 'ouvrables', moisDebutReference: 1, fractionnement: true } as const;
    const avant = conges({ enCours: { acquis: 3_000, pris: 0, brut: 3_120_000 } });
    const bascule = (periode: string) =>
      calculerPaie(entree({ periode, reglesConges: civile, congesAnterieurs: avant })).conges!
        .compteurs.precedente.acquis;
    expect(bascule('2027-01')).toBe(3_000);
    expect(bascule('2027-06')).toBe(0);
  });

  it('PAIE-CPA-010 : en novembre, le congé principal restant à prendre donne 2 ou 1 jour de fractionnement', () => {
    const attribues = (pris: number, modifications: Partial<EntreePaie> = {}) => {
      const paie = calculerPaie(
        entree({
          periode: '2026-11',
          congesAnterieurs: conges({ precedente: { acquis: 3_000, pris, brut: 0 } }),
          ...modifications,
        }),
      );
      return paie.conges!.compteurs.reliquat;
    };
    // Congé principal de 24 jours : 6 restants, puis 4, puis 2.
    expect(attribues(1_800)).toBe(200);
    expect(attribues(2_000)).toBe(100);
    expect(attribues(2_200)).toBe(0);
    expect(attribues(1_800, { periode: '2026-10' })).toBe(0);
    expect(
      attribues(1_800, {
        reglesConges: { unite: 'ouvrables', moisDebutReference: 6, fractionnement: false },
      }),
    ).toBe(0);
    const novembre = calculerPaie(
      entree({
        periode: '2026-11',
        congesAnterieurs: conges({ precedente: { acquis: 3_000, pris: 1_800, brut: 0 } }),
      }),
    );
    expect(novembre.avertissements.join(' ')).toMatch(/2 jour\(s\) de fractionnement/);
  });

  it('PAIE-CPA-011 : au départ, les congés restants sont payés au plus favorable du maintien et du dixième', () => {
    const paie = calculerPaie(
      entree({
        periode: '2026-10',
        finDeContrat: { cdd: false, indemniteFinContrat: false },
        congesAnterieurs: conges({
          precedente: { acquis: 3_000, pris: 2_400, brut: 3_120_000 },
          enCours: { acquis: 1_000, pris: 0, brut: 1_040_000 },
        }),
      }),
    );
    // Restent 6 jours acquis et 12,5 jours en cours, arrondis à 13 : 19 jours.
    // Maintien : 2 600 € × 19 / 26 = 1 900 €. Dixième : 3 120 € × 6/30 + 1 300 € = 1 924 €.
    expect(paie.conges!.solde).toEqual({
      jours: 1_900,
      indemniteCompensatrice: 192_400,
      indemniteFinContrat: 0,
    });
    expect(paie.remuneration.at(-1)).toMatchObject({
      libelle: 'Indemnité compensatrice de congés payés (19 j)',
      montant: 192_400,
    });
    expect(paie.brut).toBe(260_000 + 192_400);
    const { precedente, enCours, reliquat } = paie.conges!.compteurs;
    expect([reliquat, precedente.acquis - precedente.pris, enCours.acquis - enCours.pris]).toEqual([
      0, 0, 0,
    ]);
  });

  it('PAIE-CPA-012 : à la fin d’un contrat à durée déterminée, 10 % de fin de contrat, et des congés d’au moins le dixième du total', () => {
    const fin = (indemniteFinContrat: boolean) =>
      calculerPaie(
        entree({
          periode: '2026-10',
          salaireBase: 200_000,
          finDeContrat: { cdd: true, indemniteFinContrat },
          congesAnterieurs: conges({
            enCours: { acquis: 500, pris: 0, brut: 400_000 },
            brutContrat: 400_000,
          }),
        }),
      );
    // Trois mois à 2 000 € : indemnité de fin de contrat de 600 € ;
    // congés : (6 000 € + 600 €) / 10 = 660 €, plus que le maintien de 2 000 € × 8 / 26.
    const avec = fin(true);
    expect(avec.conges!.solde).toEqual({
      jours: 800,
      indemniteCompensatrice: 66_000,
      indemniteFinContrat: 60_000,
    });
    expect(avec.brut).toBe(200_000 + 60_000 + 66_000);
    // Sans indemnité de fin de contrat (contrat saisonnier, poursuite en CDI…) : 615,38 € au maintien.
    expect(fin(false).conges!.solde).toMatchObject({
      indemniteCompensatrice: 61_538,
      indemniteFinContrat: 0,
    });
  });

  it('PAIE-CPA-013 : une prime annuelle couvrant les congés reste hors de l’assiette du dixième', () => {
    const avec = (horsConges: boolean) =>
      calculerPaie(
        entree({ primes: [{ libelle: 'Treizième mois', montant: 260_000, horsConges }] }),
      ).conges!.compteurs.enCours.brut;
    expect(avec(false)).toBe(520_000);
    expect(avec(true)).toBe(260_000);
  });
});
