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
});
