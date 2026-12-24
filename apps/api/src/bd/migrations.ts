/**
 * Migrations SQL, appliquées dans l'ordre au démarrage (ADR-0002).
 * Une migration publiée ne se modifie jamais : on en ajoute une nouvelle.
 */
export const MIGRATIONS: ReadonlyArray<{ nom: string; sql: string }> = [
  {
    nom: '0001_socle',
    sql: `
      CREATE TABLE utilisateur (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE COLLATE NOCASE,
        nom TEXT NOT NULL,
        mot_de_passe TEXT NOT NULL,
        cree_le TEXT NOT NULL
      ) STRICT;

      CREATE TABLE session (
        jeton_hache TEXT PRIMARY KEY,
        utilisateur_id TEXT NOT NULL REFERENCES utilisateur(id) ON DELETE CASCADE,
        expire_le TEXT NOT NULL
      ) STRICT;

      CREATE TABLE structure (
        id TEXT PRIMARY KEY,
        utilisateur_id TEXT NOT NULL UNIQUE REFERENCES utilisateur(id),
        raison_sociale TEXT NOT NULL,
        forme TEXT NOT NULL CHECK (forme IN ('association', 'entreprise')),
        siret TEXT NOT NULL,
        code_naf TEXT NOT NULL,
        adresse TEXT NOT NULL,
        code_postal TEXT NOT NULL,
        ville TEXT NOT NULL,
        convention_collective TEXT NOT NULL,
        effectif TEXT NOT NULL CHECK (effectif IN ('moins_11', 'de_11_a_49', '50_et_plus')),
        taux_atmp INTEGER NOT NULL,
        assujetti_taxe_apprentissage INTEGER NOT NULL,
        taux_versement_mobilite INTEGER NOT NULL,
        sante_part_salariale INTEGER,
        sante_part_patronale INTEGER,
        cree_le TEXT NOT NULL
      ) STRICT;

      CREATE TABLE salarie (
        id TEXT PRIMARY KEY,
        structure_id TEXT NOT NULL REFERENCES structure(id),
        matricule TEXT NOT NULL,
        prenom TEXT NOT NULL,
        nom TEXT NOT NULL,
        numero_securite_sociale TEXT NOT NULL,
        adresse TEXT NOT NULL,
        code_postal TEXT NOT NULL,
        ville TEXT NOT NULL,
        emploi TEXT NOT NULL,
        classification TEXT NOT NULL,
        statut TEXT NOT NULL CHECK (statut IN ('non_cadre', 'cadre')),
        contrat TEXT NOT NULL CHECK (contrat IN ('cdi', 'cdd')),
        date_entree TEXT NOT NULL,
        date_sortie TEXT,
        heures_mensuelles INTEGER NOT NULL,
        salaire_base INTEGER NOT NULL,
        taux_impot INTEGER,
        dispense_sante INTEGER NOT NULL DEFAULT 0,
        cree_le TEXT NOT NULL,
        UNIQUE (structure_id, matricule)
      ) STRICT;

      CREATE TABLE variables (
        salarie_id TEXT NOT NULL REFERENCES salarie(id) ON DELETE CASCADE,
        periode TEXT NOT NULL,
        contenu TEXT NOT NULL,
        PRIMARY KEY (salarie_id, periode)
      ) STRICT;

      CREATE TABLE paie (
        id TEXT PRIMARY KEY,
        structure_id TEXT NOT NULL REFERENCES structure(id),
        periode TEXT NOT NULL,
        date_paiement TEXT NOT NULL,
        validee_le TEXT NOT NULL,
        UNIQUE (structure_id, periode)
      ) STRICT;

      CREATE TABLE bulletin (
        id TEXT PRIMARY KEY,
        paie_id TEXT NOT NULL REFERENCES paie(id) ON DELETE CASCADE,
        salarie_id TEXT NOT NULL REFERENCES salarie(id),
        periode TEXT NOT NULL,
        document TEXT NOT NULL,
        UNIQUE (paie_id, salarie_id)
      ) STRICT;

      CREATE INDEX bulletin_par_salarie ON bulletin (salarie_id, periode);
    `,
  },
  {
    nom: '0002_comptes_bancaires',
    sql: `
      ALTER TABLE structure ADD COLUMN iban TEXT;
      ALTER TABLE salarie ADD COLUMN iban TEXT;
    `,
  },
  {
    nom: '0003_reinitialisation_mot_de_passe',
    sql: `
      CREATE TABLE reinitialisation (
        jeton_hache TEXT PRIMARY KEY,
        utilisateur_id TEXT NOT NULL REFERENCES utilisateur(id) ON DELETE CASCADE,
        expire_le TEXT NOT NULL
      ) STRICT;
    `,
  },
  {
    nom: '0004_seuil_de_vingt_salaries',
    sql: `
      ALTER TABLE structure ADD COLUMN moins_de_vingt_salaries INTEGER NOT NULL DEFAULT 0;
    `,
  },
  {
    nom: '0005_conges_initiaux',
    sql: `
      ALTER TABLE salarie ADD COLUMN conges_initiaux TEXT;
    `,
  },
  {
    nom: '0006_regles_de_conges',
    sql: `
      ALTER TABLE structure ADD COLUMN conges_unite TEXT NOT NULL DEFAULT 'ouvrables'
        CHECK (conges_unite IN ('ouvrables', 'ouvres'));
      ALTER TABLE structure ADD COLUMN conges_mois_reference INTEGER NOT NULL DEFAULT 6;
      ALTER TABLE structure ADD COLUMN conges_fractionnement INTEGER NOT NULL DEFAULT 1;
      ALTER TABLE salarie ADD COLUMN indemnite_fin_contrat INTEGER NOT NULL DEFAULT 1;
    `,
  },
];
