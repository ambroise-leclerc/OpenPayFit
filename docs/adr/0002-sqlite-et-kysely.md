---
numero: 0002
titre: SQLite et Kysely pour la persistance
statut: accepté
date: 2026-12-23
---

# ADR-0002 — SQLite et Kysely pour la persistance

## Contexte

La version 0.1 déclarait Prisma, SQLite en développement et PostgreSQL en production. Dans les
faits :

- le client Prisma ne se générait pas dans les environnements sans accès à
  `binaries.prisma.sh` ; pour contourner, `lib/db.ts` réimplémentait à la main une partie de
  l'API Prisma au-dessus de `better-sqlite3` (470 lignes, tables en liste blanche, noms de champs
  traduits), et des tests étaient désactivés quand le client manquait ;
- un schéma Prisma est lié à un seul moteur : la promesse « PostgreSQL en production » n'avait
  ni migrations ni tests, et le job d'intégration correspondant était désactivé ;
- trois modes d'accès coexistaient (Prisma, émulation, SQL direct), sur deux vocabulaires.

Le public visé — associations et petites structures, quelques salariés — a besoin d'une
installation sans administration de base de données.

## Décision

Un seul moteur, partout : **SQLite**, via `better-sqlite3`, interrogé avec le constructeur de
requêtes typé **Kysely**.

- Les migrations sont du SQL versionné dans `apps/api/src/bd/migrations.ts`, appliquées au
  démarrage dans une transaction. Une migration publiée ne se modifie jamais.
- Tables `STRICT`, clés étrangères activées, journal WAL.
- Les tests ouvrent une base `:memory:` neuve par test : pas de fichier partagé, pas d'ordre
  d'exécution imposé.
- La base est un fichier unique dans `DOSSIER_DONNEES` ; la sauvegarde est une copie de fichier.

## Conséquences

- Aucun binaire à télécharger hors du registre npm, aucune étape de génération de code.
- Développement, tests et production exécutent exactement le même moteur.
- Une instance sert une charge modeste en écriture (un seul écrivain) : suffisant pour des
  milliers de structures de cette taille, insuffisant pour une offre hébergée à forte
  concurrence.
- Kysely reste proche du SQL et dispose d'un dialecte PostgreSQL : si une offre hébergée
  mutualisée le justifie, la migration touche les migrations et quelques types, pas les
  requêtes. Ce serait l'objet d'une nouvelle décision.
- Les données personnelles (numéros de sécurité sociale) reposent en clair dans le fichier : le
  chiffrement du volume est à la charge de l'hébergeur tant qu'un chiffrement applicatif n'est
  pas décidé.

## Options écartées

- **Garder Prisma** : cause directe de l'émulation maison ; moteur binaire, génération, et un
  schéma par base de données.
- **PostgreSQL partout** : meilleur à grande échelle, mais impose un serveur de base à chaque
  association qui s'auto-héberge et à chaque contributeur.
- **Drizzle** : équivalent ; Kysely a été préféré pour l'absence de générateur et un typage
  dérivé d'une simple interface.
- **`node:sqlite`** intégré : encore expérimental dans Node 22.
