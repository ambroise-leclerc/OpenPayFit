/** Période de paie mensuelle au format « AAAA-MM ». */
export type Periode = string;

const FORMAT = /^(\d{4})-(0[1-9]|1[0-2])$/;

const MOIS = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
];

export function estPeriode(valeur: string): valeur is Periode {
  return FORMAT.test(valeur);
}

export function decomposerPeriode(periode: Periode): { annee: number; mois: number } {
  const resultat = FORMAT.exec(periode);
  if (!resultat) throw new Error(`Période invalide : « ${periode} » (attendu AAAA-MM)`);
  return { annee: Number(resultat[1]), mois: Number(resultat[2]) };
}

export function composerPeriode(annee: number, mois: number): Periode {
  return `${annee}-${String(mois).padStart(2, '0')}`;
}

/** « décembre 2026 » */
export function libellePeriode(periode: Periode): string {
  const { annee, mois } = decomposerPeriode(periode);
  return `${MOIS[mois - 1]} ${annee}`;
}

export function periodeSuivante(periode: Periode): Periode {
  const { annee, mois } = decomposerPeriode(periode);
  return mois === 12 ? composerPeriode(annee + 1, 1) : composerPeriode(annee, mois + 1);
}

export function nombreDeJours(periode: Periode): number {
  const { annee, mois } = decomposerPeriode(periode);
  return new Date(Date.UTC(annee, mois, 0)).getUTCDate();
}

/** Premier et dernier jour de la période, au format ISO « AAAA-MM-JJ ». */
export function bornesPeriode(periode: Periode): { debut: string; fin: string } {
  return {
    debut: `${periode}-01`,
    fin: `${periode}-${String(nombreDeJours(periode)).padStart(2, '0')}`,
  };
}
