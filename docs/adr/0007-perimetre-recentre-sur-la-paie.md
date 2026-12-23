---
numero: 0007
titre: Recentrer le périmètre sur la paie mensuelle
statut: accepté
date: 2026-12-23
---

# ADR-0007 — Recentrer le périmètre sur la paie mensuelle

## Contexte

En trois mois, la version 0.1 a accumulé : DSN et « transmission automatique » à
net-entreprises, connecteurs Sage et QuickBooks, tableaux de bord analytiques, congés, notes de
frais, référentiel d'organismes, éditeur de règles de cotisations et simulateur — environ
26 000 lignes. Pendant ce temps, le cœur ne tenait pas : bulletins sans valeur de document,
calcul non vérifié, navigation à onze entrées. Plusieurs de ces modules n'étaient pas
vérifiables en l'état : une DSN conforme à la norme NEODeS et son dépôt machine à machine
supposent une inscription et des jeux d'essai auprès du GIP-MDS ; les connecteurs comptables
n'avaient jamais échangé avec un vrai logiciel.

## Décision

OpenPayFit fait d'abord **une chose, correctement : la paie mensuelle d'une petite structure,
du salarié au bulletin**. Sont retirés du code, et conservés dans l'historique git
(dernier commit : `5c3ede8`) :

| Module retiré                                          | Condition de retour                                                                                 |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| DSN (génération, validation, transmission, événements) | Spécification dédiée ; génération validée par l'outil de contrôle DSN-Val avant toute transmission  |
| Connecteurs Sage et QuickBooks                         | Besoin exprimé par des utilisateurs ; commencer par un export d'écritures de paie au format FEC     |
| Analytique                                             | Après une année de paies réelles                                                                    |
| Congés payés                                           | Spécification dédiée (acquisition, prise, indemnité) : prochain candidat, car il touche le bulletin |
| Notes de frais                                         | Hors paie ; le remboursement se saisit déjà comme élément du mois                                   |
| Éditeur de règles et simulateur                        | Non : les règles légales sont du code (ADR-0003)                                                    |
| Rôles et multi-entreprises                             | Un compte, une structure, tant qu'un besoin de délégation n'est pas spécifié                        |

Toute fonctionnalité nouvelle entre par une spécification dont les règles sont testées
(ADR-0001).

## Conséquences

- Le dépôt passe d’environ 26 000 à environ 6 500 lignes, tests compris, et chaque règle implémentée est citée par un test.
- Les structures qui utilisaient un module retiré n'ont pas de chemin de migration. Aucune
  utilisation en production n'est connue ; les migrations de la base 0.1 ne sont pas reprises.
- Sans DSN, OpenPayFit ne remplace pas à lui seul un logiciel de paie : l'employeur doit encore
  déclarer par un autre moyen. C'est la principale limite de cette version, et la priorité
  suivante une fois le calcul éprouvé.

## Options écartées

- **Tout conserver et réparer en place** : la surface à fiabiliser était hors de proportion avec
  les moyens du projet, et masquait l'état réel du cœur.
- **Garder les modules derrière des drapeaux** : du code non testé qui continue de vieillir et
  de contraindre le modèle de données.
