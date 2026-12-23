---
numero: 0009
titre: Un vocabulaire métier en français dans le code
statut: accepté
date: 2026-12-23
---

# ADR-0009 — Un vocabulaire métier en français dans le code

## Contexte

Le code mêlait deux vocabulaires : tables `User`, `Company`, `Employee` d'un côté, modèles
`Utilisateur`, `Compagnie`, `FichePaie` de l'autre, reliés par des tables de correspondance. Le
domaine — bulletin, cotisation, plafond, net social — est défini par des textes français, sans
équivalent anglais stable.

## Décision

Le métier se nomme en français, partout : types, fonctions, colonnes, routes, messages.
Les identifiants s'écrivent sans accent ni cédille (`salarie`, `periode`, `cree_le`) ; les
libellés, commentaires et messages gardent une orthographe complète. Le vocabulaire est celui
des textes et du modèle de bulletin : _salarié_ (pas employé), _structure_ pour l'employeur,
_bulletin_ (pas fiche), _paie_ pour le traitement d'un mois. Les termes purement techniques
gardent leur forme d'usage (`Router`, `props`, `hook`).

Conventions : `camelCase` pour variables et fonctions, `PascalCase` pour types et composants,
`MAJUSCULES` pour les constantes, `snake_case` pour les colonnes SQL (converties par Kysely).

## Conséquences

- Un terme du code se retrouve tel quel dans la réglementation, la spécification et l'écran.
- Plus aucune table de correspondance entre noms.
- Les contributeurs non francophones sont de fait exclus ; cohérent avec un logiciel de paie
  française dont toute la documentation est en français.

## Options écartées

- **Tout en anglais** : impose de traduire un vocabulaire réglementaire (« net social »,
  « réduction générale ») sans termes consacrés, au prix de contresens.
- **Mélange** (situation précédente) : le pire des deux.
