---
numero: 0001
titre: Tenir un registre de décisions et des spécifications traçables
statut: accepté
date: 2026-12-23
---

# ADR-0001 — Tenir un registre de décisions et des spécifications traçables

## Contexte

Jusqu'à la version 0.1, la documentation se composait de guides rédigés après coup
(`SPECIFICATIONS.md`, `DEVELOPMENT_PLAN.md`, un guide par module). Rien n'indiquait pourquoi un
choix avait été fait, ni si une règle décrite était réellement implémentée : le document de
spécification annonçait une paie « implémentée » alors que le calcul appliquait encore
« brut − 25 % ». En paie, une règle non vérifiée est une erreur sur un bulletin.

## Décision

Nous tenons deux registres versionnés avec le code, contrôlés par la CI.

- **`docs/adr/`** : une décision d'architecture par fichier `NNNN-titre.md`, au format
  Contexte / Décision / Conséquences / Options écartées. Statuts : `proposé`, `accepté`,
  `remplacé` (avec `remplace-par`), `abandonné`. Une décision acceptée ne se réécrit pas : on en
  ajoute une nouvelle qui la remplace.
- **`docs/specs/`** : une spécification par domaine, dont chaque règle porte un identifiant
  stable (`PAIE-RGD-001`) et un état (`prévue`, `implémentée`).

La **traçabilité est vérifiée par outil** (`npm run docs:check`) :

1. toute règle `implémentée` est citée par au moins un test, dans son intitulé ;
2. tout identifiant cité par un test existe dans une spécification ;
3. une règle `prévue` ne peut pas être déjà testée (l'état doit suivre le code) ;
4. numérotation continue, en-têtes complets, statuts connus, sommaires à jour.

Une décision est requise pour tout changement de dépendance structurante, de modèle de données,
de frontière entre paquets ou de périmètre fonctionnel. Une règle de spécification est requise
pour tout comportement observable par l'utilisateur ou tout calcul.

## Conséquences

- On ne peut plus déclarer une règle faite sans test qui la nomme : la CI échoue.
- Le coût d'entrée est faible : `npm run adr:new -- "Titre"` et `npm run spec:new -- "Titre"`.
- La vérification porte sur la présence d'un test, pas sur sa pertinence : la relecture reste
  nécessaire.
- À réexaminer si le nombre de règles rend les tableaux illisibles (au-delà de quelques
  centaines) : il faudra alors un format structuré plutôt que du Markdown.

## Options écartées

- **Documentation libre** (situation précédente) : a divergé du code en trois mois.
- **Outil tiers** (adr-tools, log4brains, gestionnaire d'exigences) : ne vérifie pas le lien
  règle ↔ test, qui est précisément ce qui manquait. Un script de 200 lignes sans dépendance y
  suffit.
- **Tests BDD (Gherkin)** : traçabilité native, mais une couche d'outillage de plus et des
  scénarios verbeux pour des règles de calcul qui tiennent en une ligne.
