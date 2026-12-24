import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { CamelCasePlugin, Kysely, SqliteDialect } from 'kysely';
import type { Generated } from 'kysely';
import { MIGRATIONS } from './migrations';

export interface TableUtilisateur {
  id: string;
  email: string;
  nom: string;
  motDePasse: string;
  creeLe: string;
}

export interface TableSession {
  jetonHache: string;
  utilisateurId: string;
  expireLe: string;
}

export interface TableStructure {
  id: string;
  utilisateurId: string;
  raisonSociale: string;
  forme: 'association' | 'entreprise';
  siret: string;
  codeNaf: string;
  adresse: string;
  codePostal: string;
  ville: string;
  conventionCollective: string;
  effectif: 'moins_11' | 'de_11_a_49' | '50_et_plus';
  tauxAtmp: number;
  assujettiTaxeApprentissage: number;
  moinsDeVingtSalaries: number;
  congesUnite: 'ouvrables' | 'ouvres';
  congesMoisReference: number;
  congesFractionnement: number;
  tauxVersementMobilite: number;
  santePartSalariale: number | null;
  santePartPatronale: number | null;
  iban: string | null;
  creeLe: string;
}

export interface TableSalarie {
  id: string;
  structureId: string;
  matricule: string;
  prenom: string;
  nom: string;
  numeroSecuriteSociale: string;
  adresse: string;
  codePostal: string;
  ville: string;
  emploi: string;
  classification: string;
  statut: 'non_cadre' | 'cadre';
  contrat: 'cdi' | 'cdd';
  dateEntree: string;
  dateSortie: string | null;
  heuresMensuelles: number;
  salaireBase: number;
  tauxImpot: number | null;
  dispenseSante: Generated<number>;
  indemniteFinContrat: Generated<number>;
  iban: string | null;
  /** JSON de `Salarie['congesInitiaux']`. */
  congesInitiaux: string | null;
  creeLe: string;
}

export interface Schema {
  utilisateur: TableUtilisateur;
  session: TableSession;
  reinitialisation: TableSession;
  structure: TableStructure;
  salarie: TableSalarie;
  variables: { salarieId: string; periode: string; contenu: string };
  paie: {
    id: string;
    structureId: string;
    periode: string;
    datePaiement: string;
    valideeLe: string;
  };
  bulletin: { id: string; paieId: string; salarieId: string; periode: string; document: string };
}

export type Base = Kysely<Schema>;

function migrer(sqlite: Database.Database): void {
  sqlite.exec(
    'CREATE TABLE IF NOT EXISTS migration (nom TEXT PRIMARY KEY, appliquee_le TEXT NOT NULL)',
  );
  const appliquees = new Set(
    sqlite
      .prepare('SELECT nom FROM migration')
      .all()
      .map((ligne) => (ligne as { nom: string }).nom),
  );
  for (const migration of MIGRATIONS) {
    if (appliquees.has(migration.nom)) continue;
    sqlite.transaction(() => {
      sqlite.exec(migration.sql);
      sqlite
        .prepare('INSERT INTO migration (nom, appliquee_le) VALUES (?, ?)')
        .run(migration.nom, new Date().toISOString());
    })();
  }
}

/** Ouvre (et met à niveau) la base. `:memory:` donne une base jetable pour les tests. */
export function ouvrirBase(chemin: string): Base {
  if (chemin !== ':memory:') fs.mkdirSync(path.dirname(chemin), { recursive: true });
  const sqlite = new Database(chemin);
  sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('foreign_keys = ON');
  migrer(sqlite);
  return new Kysely<Schema>({
    dialect: new SqliteDialect({ database: sqlite }),
    plugins: [new CamelCasePlugin()],
  });
}
