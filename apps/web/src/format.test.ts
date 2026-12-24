import { describe, expect, it } from 'vitest';
import {
  ecrireMontant,
  ecrireTaux,
  hebdomadaire,
  joursOuvrables,
  lireHeures,
  lireMontant,
  lireTaux,
  mensualiser,
} from './format';

describe('saisie des nombres', () => {
  it('IHM-FMT-001 : lit les montants à la française, au centime exact', () => {
    expect(lireMontant('1 850,50')).toBe(185_050);
    expect(lireMontant('1850.5 €')).toBe(185_050);
    expect(lireMontant('0,29')).toBe(29);
    expect(lireMontant('1 234 567,89')).toBe(123_456_789);
    expect(ecrireMontant(185_050)).toBe('1850,50');
  });

  it('IHM-FMT-001 : refuse ce qui n’est pas un nombre plutôt que de deviner', () => {
    expect(lireMontant('')).toBeNull();
    expect(lireMontant('douze')).toBeNull();
    expect(lireMontant('-50')).toBeNull();
    expect(lireMontant('12,345')).toBeNull();
    expect(lireTaux('1,2,3')).toBeNull();
  });

  it('IHM-FMT-001 : convertit taux et durées', () => {
    expect(lireTaux('1,2')).toBe(1_200);
    expect(lireTaux('0,016 %')).toBe(16);
    expect(ecrireTaux(1_200)).toBe('1,2');
    expect(lireHeures('17,5')).toBe(1_750);
    expect(mensualiser(3_500)).toBe(15_167);
    expect(hebdomadaire(15_167)).toBe(35);
  });

  it('IHM-FMT-002 : compte les jours ouvrables d’un congé, dimanches exclus', () => {
    // Du lundi 3 au samedi 15 août 2026 : deux semaines de six jours.
    expect(joursOuvrables('2026-08-03', '2026-08-15')).toBe(12);
    expect(joursOuvrables('2026-08-08', '2026-08-10')).toBe(2);
    expect(joursOuvrables('2026-08-09', '2026-08-09')).toBe(0);
    // En jours ouvrés, les samedis ne comptent pas non plus.
    expect(joursOuvrables('2026-08-03', '2026-08-15', true)).toBe(10);
  });
});
