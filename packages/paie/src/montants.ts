/**
 * Représentation des montants et des taux.
 *
 * Aucun nombre flottant ne représente de l'argent (ADR-0004) :
 * - un montant est un nombre entier de centimes ;
 * - un taux est un nombre entier de millièmes de pour cent (6,90 % = 6 900) ;
 * - une durée est un nombre entier de centièmes d'heure (151,67 h = 15 167).
 */

export type Centimes = number;
export type Taux = number;
export type CentiHeures = number;

const UN_TAUX = 100_000;

/** Arrondi au plus proche, la demie s'éloignant de zéro (arrondi « commercial »). */
export function arrondir(valeur: number): number {
  return Math.sign(valeur) * Math.round(Math.abs(valeur) + Number.EPSILON);
}

/** Applique un taux à une assiette et arrondit au centime. */
export function appliquerTaux(assiette: Centimes, taux: Taux): Centimes {
  return arrondir((assiette * taux) / UN_TAUX);
}

/** Calcule `montant × numerateur / denominateur`, arrondi au centime. */
export function proratiser(montant: Centimes, numerateur: number, denominateur: number): Centimes {
  if (denominateur === 0) return 0;
  return arrondir((montant * numerateur) / denominateur);
}

export function borner(valeur: number, min: number, max: number): number {
  return Math.min(Math.max(valeur, min), max);
}

const formatEuros = new Intl.NumberFormat('fr-FR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** « 1 823,03 » — sans symbole, avec espaces insécables étroites remplacées par des espaces simples. */
export function formaterMontant(montant: Centimes): string {
  return formatEuros.format(montant / 100).replace(/[\u202f\u00a0]/g, ' ');
}

export function formaterEuros(montant: Centimes): string {
  return `${formaterMontant(montant)} €`;
}

/** « 6,90 » pour 6 900 ; conserve trois décimales si nécessaire (« 0,016 »). */
export function formaterTaux(taux: Taux): string {
  const decimales = taux % 10 === 0 ? 2 : 3;
  return (taux / 1000).toFixed(decimales).replace('.', ',');
}

export function formaterHeures(duree: CentiHeures): string {
  return (duree / 100).toFixed(2).replace('.', ',');
}
