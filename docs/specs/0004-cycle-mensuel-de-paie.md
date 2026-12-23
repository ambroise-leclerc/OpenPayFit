---
numero: 0004
titre: Cycle mensuel de paie
statut: en vigueur
date: 2026-12-23
---

# SPEC-0004 — Cycle mensuel de paie

## Objet

Chaque mois : vérifier les éléments variables, contrôler les montants, valider, remettre les
bulletins. Le cycle doit tenir en quelques minutes pour une structure de quelques salariés.

## Périmètre

Une paie par structure et par mois civil. Non couvert : acomptes, paies hors cycle, ordre de
virement (fichier SEPA), envoi des bulletins par e-mail, clôture annuelle.

## Règles

| Identifiant  | Règle                                                                                                                                                                                                                                       | Source                             | État        |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- | ----------- |
| PAIE-BRO-001 | Tant qu'une paie n'est pas validée, c'est un brouillon : le résultat est recalculé à chaque lecture depuis les fiches, les variables et les cumuls ; rien n'est figé.                                                                       | ADR-0006                           | implémentée |
| PAIE-BRO-002 | Une paie retient les salariés présents au moins un jour sur le mois (entre date d'entrée et date de sortie) ; sans salarié présent, elle ne peut pas être validée.                                                                          | —                                  | implémentée |
| PAIE-VAR-001 | Les éléments du mois d'un salarié — primes soumises, heures d'absence non rémunérée, remboursements — s'enregistrent indépendamment et renvoient aussitôt le bulletin recalculé ; une absence supérieure à la durée du contrat est refusée. | —                                  | implémentée |
| PAIE-VAL-001 | La validation, datée du jour de paiement, enregistre pour chaque salarié un bulletin autoportant. Ensuite, ni les variables du mois ni les fiches ne peuvent le modifier, et une seconde validation est refusée.                            | ADR-0006 ; C. trav. R. 3243-1, 11° | implémentée |
| PAIE-CUM-001 | Les cumuls annuels d'un bulletin partent de ceux du dernier bulletin validé du même salarié dans l'année civile ; ils repartent de zéro en janvier.                                                                                         | ADR-0003                           | implémentée |
| PAIE-CUM-002 | Les paies se valident dans l'ordre, sans sauter de mois ; seule la dernière paie validée peut être rouverte.                                                                                                                                | ADR-0006                           | implémentée |
| PAIE-TDB-001 | Le tableau de bord propose le mois à traiter — celui qui suit la dernière paie validée, à défaut le mois en cours — et liste les paies validées avec le net versé et le coût total.                                                         | —                                  | implémentée |
| PAIE-VIR-001 | Après validation, un fichier de virements SEPA peut être téléchargé.                                                                                                                                                                        | —                                  | prévue      |
