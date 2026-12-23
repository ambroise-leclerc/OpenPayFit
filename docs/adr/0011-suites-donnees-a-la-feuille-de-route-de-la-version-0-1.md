---
numero: 0011
titre: Suites données à la feuille de route de la version 0.1
statut: accepté
date: 2026-12-23
---

# ADR-0011 — Suites données à la feuille de route de la version 0.1

## Contexte

Le README de la version 0.1 (dernier commit : `5c3ede8`) annonçait cinq chantiers. La refonte
(ADR-0007) a resserré le périmètre sans dire ce que devenait chacun. Par ailleurs, les
spécifications portent leurs propres règles « prévues ». Il faut une seule liste, et une réponse
pour chaque ligne de l'ancienne.

## Décision

La feuille de route est désormais **l'ensemble des règles à l'état « prévue » dans les
spécifications** ; le README n'en donne qu'un résumé. Les cinq chantiers hérités sont tranchés
ainsi :

| Chantier annoncé en 0.1                                 | Suite donnée                                                                                                                                           |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Tranches progressives (plafond de la sécurité sociale)  | Fait par le moteur de la version 0.2 (`PAIE-TRA-*`, SPEC-0002).                                                                                        |
| Notifications par e-mail (congés, notes de frais, paie) | Réduit à la paie : récapitulatif de validation et mot de passe oublié (ADR-0010). Congés et notes de frais sont hors périmètre (ADR-0007).             |
| Exports comptables avancés (FEC, Cegid, EBP)            | Une écriture de paie aux colonnes du fichier des écritures comptables (`PAIE-ECR-001`), que ces logiciels savent importer. Pas de format propriétaire. |
| Support multi-pays                                      | Écarté. Le moteur, le bulletin et le vocabulaire sont ceux du droit français ; un autre pays serait un autre produit.                                  |
| Application mobile native                               | Écartée. L'interface web est utilisable sur téléphone (SPEC-0005) ; une seconde base de code ne se justifie pas pour un usage mensuel.                 |

## Conséquences

- Un chantier n'existe que s'il a une règle dans une spécification ; `npm run docs:check` en
  donne le compte.
- Les formats d'import propres à Cegid ou EBP ne sont pas produits : si le fichier générique
  ne suffit pas à des utilisateurs, ouvrir une règle par logiciel, avec un fichier d'essai
  accepté par ce logiciel.
- Les deux abandons sont à réexaminer si le projet change de public (éditeur multi-pays,
  salariés consultant leurs bulletins sur téléphone).

## Options écartées

- **Reprendre la liste telle quelle** : trois lignes sur cinq contredisaient le recentrage
  décidé dans l'ADR-0007.
- **Tenir une feuille de route dans un fichier séparé** : elle divergerait des spécifications,
  comme le README de la 0.1 avait divergé du code.
