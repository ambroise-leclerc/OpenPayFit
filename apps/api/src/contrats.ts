/**
 * Contrat de l'API : schémas de validation des entrées et types des réponses.
 * L'interface web importe ces types ; c'est la seule source de vérité (ADR-0005).
 */
import type { DocumentBulletin, ResultatPaie } from '@openpayfit/paie';
import { z } from 'zod';

const texte = (max = 120) => z.string().trim().min(1, 'Ce champ est requis.').max(max);
const centimes = z.number().int().min(0).max(100_000_000);
const taux = z.number().int().min(0).max(100_000);
const date = z.iso.date('Date invalide.');
/** Jours ouvrables de congés, en centièmes de jour. */
const centiJours = z.number().int().min(0).max(6_000);
export const periode = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Période invalide.');

function luhnValide(chiffres: string): boolean {
  let total = 0;
  for (let i = 0; i < chiffres.length; i++) {
    let chiffre = Number(chiffres[chiffres.length - 1 - i]);
    if (i % 2 === 1) chiffre = chiffre * 2 > 9 ? chiffre * 2 - 9 : chiffre * 2;
    total += chiffre;
  }
  return total % 10 === 0;
}

/** Numéro de sécurité sociale : 13 caractères + clé de contrôle (97 − n mod 97). */
function nirValide(nir: string): boolean {
  if (!/^[12]\d{4}(\d{2}|2A|2B)\d{8}$/.test(nir)) return false;
  const numerique = nir.slice(0, 13).replace('2A', '19').replace('2B', '18');
  return 97 - Number(BigInt(numerique) % 97n) === Number(nir.slice(13));
}

/** IBAN : contrôle ISO 13616 (les quatre premiers caractères en fin, modulo 97 égal à 1). */
function ibanValide(iban: string): boolean {
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return false;
  const chiffres = (iban.slice(4) + iban.slice(0, 4)).replace(/[A-Z]/g, (lettre) =>
    String(lettre.charCodeAt(0) - 55),
  );
  return BigInt(chiffres) % 97n === 1n;
}

const sansEspaces = (valeur: unknown) =>
  typeof valeur === 'string' ? valeur.replace(/\s/g, '').toUpperCase() : valeur;

/** Compte bancaire facultatif : une saisie vide vaut « non renseigné ». */
const iban = z.preprocess((valeur) => {
  const nettoye = sansEspaces(valeur ?? null);
  return nettoye === '' ? null : nettoye;
}, z.string().refine(ibanValide, 'Cet IBAN n’est pas valide.').nullable());

export const inscription = z.object({
  nom: texte(),
  email: z.email('Adresse e-mail invalide.').max(200),
  motDePasse: z.string().min(10, 'Au moins 10 caractères.').max(200),
});
export type Inscription = z.infer<typeof inscription>;

export const connexion = z.object({ email: z.string().max(200), motDePasse: z.string().max(200) });
export type Connexion = z.infer<typeof connexion>;

export const oubliMotDePasse = z.object({ email: z.string().trim().max(200) });
export const reinitialisation = z.object({
  jeton: z.string().min(20).max(200),
  motDePasse: z.string().min(10, 'Au moins 10 caractères.').max(200),
});
export type Reinitialisation = z.infer<typeof reinitialisation>;

export const structure = z.object({
  raisonSociale: texte(),
  forme: z.enum(['association', 'entreprise']),
  siret: z.preprocess(
    sansEspaces,
    z
      .string()
      .regex(/^\d{14}$/, 'Le SIRET comporte 14 chiffres.')
      .refine(luhnValide, 'Ce SIRET n’est pas valide.'),
  ),
  codeNaf: z.preprocess(sansEspaces, z.string().regex(/^\d{4}[A-Z]$/, 'Format attendu : 9499Z.')),
  adresse: texte(200),
  codePostal: z.string().regex(/^\d{5}$/, 'Code postal à 5 chiffres.'),
  ville: texte(),
  conventionCollective: texte(200),
  effectif: z.enum(['moins_11', 'de_11_a_49', '50_et_plus']),
  tauxAtmp: taux,
  assujettiTaxeApprentissage: z.boolean(),
  /** Utile entre 11 et 49 salariés : seuil de la déduction sur les heures supplémentaires. */
  moinsDeVingtSalaries: z.boolean().default(false),
  /** Décompte des congés : jours ouvrables (cas légal) ou jours ouvrés. */
  congesUnite: z.enum(['ouvrables', 'ouvres']).default('ouvrables'),
  /** Mois d'ouverture de la période de référence des congés ; juin à défaut d'accord. */
  congesMoisReference: z.number().int().min(1).max(12).default(6),
  /** Faux si un accord ou les salariés écartent les jours de fractionnement. */
  congesFractionnement: z.boolean().default(true),
  tauxVersementMobilite: taux,
  /** null : pas de complémentaire santé collective. */
  complementaireSante: z.object({ partSalariale: centimes, partPatronale: centimes }).nullable(),
  /** Compte débité par les virements de salaires ; null tant qu'il n'est pas renseigné. */
  iban,
});
export type Structure = z.infer<typeof structure>;

export const salarie = z
  .object({
    matricule: texte(20),
    prenom: texte(),
    nom: texte(),
    numeroSecuriteSociale: z.preprocess(
      sansEspaces,
      z
        .string()
        .refine(nirValide, 'Numéro de sécurité sociale invalide (15 caractères, clé comprise).'),
    ),
    adresse: texte(200),
    codePostal: z.string().regex(/^\d{5}$/, 'Code postal à 5 chiffres.'),
    ville: texte(),
    emploi: texte(),
    classification: texte(),
    statut: z.enum(['non_cadre', 'cadre']),
    contrat: z.enum(['cdi', 'cdd']),
    dateEntree: date,
    dateSortie: date.nullable(),
    heuresMensuelles: z
      .number()
      .int()
      .min(100, 'Durée trop faible.')
      .max(20_000, 'Durée trop élevée.'),
    salaireBase: centimes,
    tauxImpot: taux.nullable(),
    dispenseSante: z.boolean(),
    /** Contrat à durée déterminée : faux si l'indemnité de fin de contrat n'est pas due. */
    indemniteFinContrat: z.boolean().default(true),
    /**
     * Congés payés à la première paie faite dans OpenPayFit, pour un salarié déjà en poste :
     * jours ouvrables en centièmes. null : le salarié part de zéro.
     */
    congesInitiaux: z
      .object({
        acquis: centiJours,
        pris: centiJours,
        /** Rémunération brute de la période close ; 0 si inconnue (pas de comparaison au dixième). */
        brut: centimes,
        enCours: centiJours,
        brutEnCours: centimes,
        /** Brut versé depuis l'embauche, pour les indemnités de fin de contrat à durée déterminée. */
        brutContrat: centimes.default(0),
      })
      .refine((c) => c.pris <= c.acquis, {
        path: ['pris'],
        message: 'Plus de jours pris que de jours acquis.',
      })
      .nullable()
      .default(null),
    /** Compte sur lequel le salaire est viré ; null si le salarié est payé autrement. */
    iban,
  })
  .refine((s) => s.dateSortie === null || s.dateSortie >= s.dateEntree, {
    path: ['dateSortie'],
    message: 'La sortie ne peut pas précéder l’entrée.',
  });
export type Salarie = z.infer<typeof salarie>;

const ligneLibre = z.object({
  libelle: texte(60),
  montant: z.number().int().min(1).max(100_000_000),
  /** Prime annuelle couvrant aussi les congés : hors assiette de l'indemnité de congés. */
  horsConges: z.boolean().optional(),
});

/** Éléments variables d'un salarié pour un mois. */
export const variables = z.object({
  primes: z.array(ligneLibre).max(10),
  heuresAbsence: z.number().int().min(0).max(20_000),
  /** Arrêt pour maladie ou accident non professionnels. */
  heuresMaladie: z.number().int().min(0).max(20_000).default(0),
  /** Accident du travail, maternité et autres absences assimilées à du travail pour les congés. */
  heuresAssimilees: z.number().int().min(0).max(20_000).default(0),
  remboursements: z.array(ligneLibre).max(10),
  /** Heures supplémentaires (temps plein) ou complémentaires (temps partiel), par majoration. */
  heuresMajorees: z
    .array(
      z.object({
        heures: z.number().int().min(1).max(20_000),
        majoration: z.number().int().min(10_000, 'Majoration d’au moins 10 %.').max(100_000),
      }),
    )
    .max(4)
    .default([]),
  /** Congés payés pris sur le mois : dates et jours ouvrables décomptés (centièmes). */
  conges: z
    .array(
      z
        .object({
          debut: date,
          fin: date,
          jours: z.number().int().min(50, 'Au moins une demi-journée.').max(3_100),
        })
        .refine((c) => c.fin >= c.debut, {
          path: ['fin'],
          message: 'La fin du congé ne peut pas précéder son début.',
        }),
    )
    .max(5)
    .default([]),
});
export type Variables = z.infer<typeof variables>;

export const validation = z.object({ datePaiement: date });
export type Validation = z.infer<typeof validation>;

// ——— Réponses ———

export interface Utilisateur {
  id: string;
  nom: string;
  email: string;
}

export interface Moi {
  utilisateur: Utilisateur;
  structure: (Structure & { id: string }) | null;
}

export type SalarieEnregistre = Salarie & { id: string };

export interface LignePaie {
  salarie: Pick<SalarieEnregistre, 'id' | 'prenom' | 'nom' | 'emploi'>;
  /** Identifiant du bulletin archivé ; null tant que la paie n'est pas validée. */
  bulletinId: string | null;
  variables: Variables;
  paie: ResultatPaie;
}

export interface Paie {
  periode: string;
  statut: 'brouillon' | 'validee';
  datePaiement: string | null;
  /** Vrai si c'est la dernière paie validée : elle seule peut être rouverte. */
  rouvrable: boolean;
  /** Raison pour laquelle la paie ne peut pas être validée, le cas échéant. */
  blocage: string | null;
  lignes: LignePaie[];
}

export interface ResumePaie {
  periode: string;
  statut: 'brouillon' | 'validee';
  salaries: number;
  netAPayer: number;
  totalVerseEmployeur: number;
}

export interface TableauDeBord {
  /** Mois à traiter : celui qui suit la dernière paie validée, ou le mois en cours. */
  periodeCourante: string;
  paies: ResumePaie[];
}

export interface ErreurApi {
  erreur: string;
  champs?: Record<string, string>;
}

export type { DocumentBulletin };
