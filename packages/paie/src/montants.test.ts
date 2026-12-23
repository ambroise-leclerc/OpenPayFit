import { describe, expect, it } from 'vitest';
import { appliquerTaux, arrondir, formaterMontant, formaterTaux, proratiser } from './montants';
import { bornesPeriode, libellePeriode, periodeSuivante } from './periode';

describe('montants', () => {
  it('PAIE-MNT-001 : arrondit au centime le plus proche, la demie vers le haut', () => {
    expect(arrondir(12.5)).toBe(13);
    expect(arrondir(12.49)).toBe(12);
    expect(arrondir(-12.5)).toBe(-13);
    expect(appliquerTaux(182_303, 6_900)).toBe(12_579);
    expect(appliquerTaux(100_000, 16)).toBe(16);
    expect(proratiser(100_000, 1, 3)).toBe(33_333);
    expect(proratiser(100_000, 1, 0)).toBe(0);
  });

  it('formate à la française', () => {
    expect(formaterMontant(182_303)).toBe('1 823,03');
    expect(formaterMontant(-4_250)).toBe('-42,50');
    expect(formaterTaux(6_900)).toBe('6,90');
    expect(formaterTaux(16)).toBe('0,016');
  });
});

describe('périodes', () => {
  it('nomme, enchaîne et borne les mois', () => {
    expect(libellePeriode('2026-12')).toBe('décembre 2026');
    expect(periodeSuivante('2026-12')).toBe('2027-01');
    expect(bornesPeriode('2028-02')).toEqual({ debut: '2028-02-01', fin: '2028-02-29' });
  });
});
