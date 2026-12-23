// Outillage du registre de décisions (docs/adr) et des spécifications (docs/specs).
//
//   node outils/docs.mjs check          vérifie le format, la numérotation et la traçabilité
//   node outils/docs.mjs index          régénère les sommaires README.md
//   node outils/docs.mjs adr "Titre"    crée une nouvelle décision à partir du gabarit
//   node outils/docs.mjs spec "Titre"   crée une nouvelle spécification à partir du gabarit
//
// La traçabilité relie chaque règle « implémentée » d'une spécification à au moins un test
// qui cite son identifiant, et chaque identifiant cité par un test à une règle (ADR-0001).
import fs from 'node:fs';
import path from 'node:path';

const RACINE = path.resolve(import.meta.dirname, '..');
const GENRES = {
  adr: {
    dossier: 'docs/adr',
    titre: 'Registre des décisions d’architecture',
    statuts: ['proposé', 'accepté', 'remplacé', 'abandonné'],
    sections: ['Contexte', 'Décision', 'Conséquences', 'Options écartées'],
  },
  spec: {
    dossier: 'docs/specs',
    titre: 'Spécifications',
    statuts: ['brouillon', 'en vigueur', 'retirée'],
    sections: ['Objet', 'Périmètre', 'Règles'],
  },
};
const ETATS = ['implémentée', 'prévue'];
const IDENTIFIANT = /\b[A-Z]{3,4}(?:-[A-Z]{3})?-\d{3}\b/g;
const DOSSIERS_DE_TESTS = ['packages', 'apps'];

function lireDocuments(genre) {
  const { dossier } = GENRES[genre];
  return fs
    .readdirSync(path.join(RACINE, dossier))
    .filter((nom) => /^\d{4}-.+\.md$/.test(nom))
    .sort()
    .map((nom) => {
      const texte = fs.readFileSync(path.join(RACINE, dossier, nom), 'utf8');
      const entete = /^---\n([\s\S]*?)\n---\n/.exec(texte);
      const champs = Object.fromEntries(
        (entete?.[1] ?? '').split('\n').map((ligne) => {
          const separateur = ligne.indexOf(':');
          return [ligne.slice(0, separateur).trim(), ligne.slice(separateur + 1).trim()];
        }),
      );
      return { nom, chemin: `${dossier}/${nom}`, texte, entete: Boolean(entete), champs };
    });
}

/** Règles déclarées dans les tableaux « | IDENTIFIANT | règle | source | état | » des spécifications. */
function lireRegles(specs) {
  const regles = [];
  for (const spec of specs) {
    for (const ligne of spec.texte.split('\n')) {
      const cellules = ligne.split('|').map((cellule) => cellule.trim());
      const identifiant = cellules[1] ?? '';
      if (identifiant.match(IDENTIFIANT)?.[0] !== identifiant) continue;
      regles.push({ identifiant, etat: cellules.at(-2), spec: spec.chemin });
    }
  }
  return regles;
}

function fichiersDeTests(dossier = RACINE, trouves = []) {
  for (const entree of fs.readdirSync(dossier, { withFileTypes: true })) {
    if (['node_modules', 'dist', '.git'].includes(entree.name)) continue;
    const chemin = path.join(dossier, entree.name);
    if (entree.isDirectory()) {
      if (dossier !== RACINE || DOSSIERS_DE_TESTS.includes(entree.name))
        fichiersDeTests(chemin, trouves);
    } else if (/\.test\.tsx?$/.test(entree.name)) {
      trouves.push(chemin);
    }
  }
  return trouves;
}

function sommaire(genre) {
  const { titre } = GENRES[genre];
  const lignes = lireDocuments(genre).map(
    (doc) =>
      `| [${doc.champs.numero}](${doc.nom}) | ${doc.champs.titre} | ${doc.champs.statut} | ${doc.champs.date} |`,
  );
  return [
    `# ${titre}`,
    '',
    '<!-- Fichier généré par `npm run docs:index` : ne pas le modifier à la main. -->',
    '',
    '| N° | Titre | Statut | Date |',
    '| --- | --- | --- | --- |',
    ...lignes,
    '',
    `Créer une entrée : \`npm run ${genre}:new -- "Titre"\`. Les règles du jeu sont décrites dans [ADR-0001](${genre === 'adr' ? '' : '../adr/'}0001-registre-de-decisions-et-specifications.md).`,
    '',
  ].join('\n');
}

function verifier() {
  const erreurs = [];
  for (const genre of Object.keys(GENRES)) {
    const { dossier, statuts, sections } = GENRES[genre];
    const documents = lireDocuments(genre);
    documents.forEach((doc, rang) => {
      const signaler = (message) => erreurs.push(`${doc.chemin} : ${message}`);
      const attendu = String(rang + 1).padStart(4, '0');
      if (!doc.entete) return signaler('en-tête « --- » manquant');
      if (!doc.nom.startsWith(`${attendu}-`))
        signaler(`numérotation discontinue (attendu ${attendu})`);
      if (doc.champs.numero !== doc.nom.slice(0, 4))
        signaler('le champ « numero » ne correspond pas au nom du fichier');
      if (!doc.champs.titre) signaler('champ « titre » manquant');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(doc.champs.date ?? ''))
        signaler('champ « date » manquant ou mal formé (AAAA-MM-JJ)');
      if (!statuts.includes(doc.champs.statut))
        signaler(`statut « ${doc.champs.statut} » inconnu (${statuts.join(', ')})`);
      if (doc.champs.statut === 'remplacé' && !/^\d{4}$/.test(doc.champs['remplace-par'] ?? '')) {
        signaler('une décision remplacée indique « remplace-par: NNNN »');
      }
      for (const section of sections) {
        if (!doc.texte.includes(`\n## ${section}`)) signaler(`section « ## ${section} » manquante`);
      }
    });
    const index = path.join(RACINE, dossier, 'README.md');
    if (!fs.existsSync(index) || fs.readFileSync(index, 'utf8') !== sommaire(genre)) {
      erreurs.push(`${dossier}/README.md : sommaire périmé, lancer « npm run docs:index »`);
    }
  }

  const regles = lireRegles(lireDocuments('spec'));
  const connues = new Map();
  for (const regle of regles) {
    if (connues.has(regle.identifiant))
      erreurs.push(`${regle.spec} : règle ${regle.identifiant} déclarée deux fois`);
    if (!ETATS.includes(regle.etat))
      erreurs.push(`${regle.spec} : état « ${regle.etat} » inconnu pour ${regle.identifiant}`);
    connues.set(regle.identifiant, regle);
  }
  const testees = new Map();
  for (const fichier of fichiersDeTests()) {
    for (const identifiant of fs.readFileSync(fichier, 'utf8').match(IDENTIFIANT) ?? []) {
      testees.set(identifiant, path.relative(RACINE, fichier));
    }
  }
  for (const regle of regles) {
    if (regle.etat === 'implémentée' && !testees.has(regle.identifiant)) {
      erreurs.push(
        `${regle.spec} : règle ${regle.identifiant} implémentée mais citée par aucun test`,
      );
    }
    if (regle.etat === 'prévue' && testees.has(regle.identifiant)) {
      erreurs.push(
        `${regle.spec} : règle ${regle.identifiant} testée mais encore marquée « prévue »`,
      );
    }
  }
  for (const [identifiant, fichier] of testees) {
    if (!connues.has(identifiant))
      erreurs.push(`${fichier} : identifiant ${identifiant} absent des spécifications`);
  }

  if (erreurs.length > 0) {
    console.error(erreurs.map((erreur) => `✗ ${erreur}`).join('\n'));
    console.error(`\n${erreurs.length} problème(s) dans la documentation.`);
    process.exit(1);
  }
  const implementees = regles.filter((regle) => regle.etat === 'implémentée').length;
  console.info(
    `Documentation cohérente : ${lireDocuments('adr').length} décisions, ${lireDocuments('spec').length} spécifications, ` +
      `${regles.length} règles dont ${implementees} implémentées et testées.`,
  );
}

function creer(genre, titre) {
  if (!titre) {
    console.error(`Usage : npm run ${genre}:new -- "Titre"`);
    process.exit(1);
  }
  const { dossier } = GENRES[genre];
  const numero = String(lireDocuments(genre).length + 1).padStart(4, '0');
  const slug = titre
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const gabarit = fs.readFileSync(path.join(RACINE, dossier, 'gabarit.md'), 'utf8');
  const contenu = gabarit
    .replace('NNNN', numero)
    .replace('Titre', titre)
    .replace('AAAA-MM-JJ', new Date().toISOString().slice(0, 10));
  const chemin = path.join(dossier, `${numero}-${slug}.md`);
  fs.writeFileSync(path.join(RACINE, chemin), contenu);
  ecrireSommaires();
  console.info(`Créé : ${chemin}`);
}

function ecrireSommaires() {
  for (const genre of Object.keys(GENRES)) {
    fs.writeFileSync(path.join(RACINE, GENRES[genre].dossier, 'README.md'), sommaire(genre));
  }
}

const [commande, argument] = process.argv.slice(2);
if (commande === 'check') verifier();
else if (commande === 'index') ecrireSommaires();
else if (commande === 'adr' || commande === 'spec') creer(commande, argument);
else {
  console.error('Commandes : check, index, adr "Titre", spec "Titre"');
  process.exit(1);
}
