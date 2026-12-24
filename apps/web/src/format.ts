import { formaterMontant } from '@openpayfit/paie';

/** « 1 850,50 » → 185 050 centimes ; null si la saisie n'est pas un montant. */
export function lireMontant(saisie: string): number | null {
  const propre = saisie.replace(/[\s\u00a0\u202f€]/g, '').replace(',', '.');
  if (!/^\d+(\.\d{0,2})?$/.test(propre)) return null;
  return Math.round(Number(propre) * 100);
}

/** « 1,2 » (pour cent) → 1 200 millièmes de pour cent ; null si la saisie est invalide. */
export function lireTaux(saisie: string): number | null {
  const propre = saisie.replace(/[\s%]/g, '').replace(',', '.');
  if (!/^\d+(\.\d{0,3})?$/.test(propre)) return null;
  return Math.round(Number(propre) * 1000);
}

/** Saisie en heures (« 35 », « 17,5 ») → centièmes d'heure. */
export function lireHeures(saisie: string): number | null {
  const propre = saisie.replace(/[\sh]/g, '').replace(',', '.');
  if (!/^\d+(\.\d{0,2})?$/.test(propre)) return null;
  return Math.round(Number(propre) * 100);
}

export const ecrireMontant = (centimes: number) => formaterMontant(centimes).replace(/ /g, '');
export const ecrireTaux = (taux: number) => String(taux / 1000).replace('.', ',');
export const ecrireHeures = (centiHeures: number) => String(centiHeures / 100).replace('.', ',');

/** Durée mensuelle moyenne pour un horaire hebdomadaire : 35 h → 151,67 h. */
export const mensualiser = (heuresHebdo: number) => Math.round((heuresHebdo * 52) / 12);
export const hebdomadaire = (heuresMensuelles: number) =>
  Math.round((heuresMensuelles * 12) / 52) / 100;

export const majuscule = (texte: string) => texte.charAt(0).toUpperCase() + texte.slice(1);

/** IBAN par groupes de quatre caractères, comme sur un relevé d'identité bancaire. */
export const ecrireIban = (iban: string | null) => (iban ?? '').replace(/(.{4})(?=.)/g, '$1 ');

/**
 * Jours ouvrables entre deux dates incluses : tous les jours sauf les dimanches.
 * Les jours fériés chômés ne sont pas connus ici ; l'utilisateur corrige le nombre proposé.
 */
export function joursOuvrables(debut: string, fin: string, ouvres = false): number {
  const dernier = Date.parse(`${fin}T00:00:00Z`);
  let jours = 0;
  for (let jour = Date.parse(`${debut}T00:00:00Z`); jour <= dernier; jour += 86_400_000) {
    const semaine = new Date(jour).getUTCDay();
    // En jours ouvrés, le samedi n'est pas décompté non plus.
    if (semaine !== 0 && !(ouvres && semaine === 6)) jours += 1;
  }
  return jours;
}
