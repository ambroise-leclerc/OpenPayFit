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

Une paie par structure et par mois civil. Non couvert : acomptes, paies hors cycle, envoi des
bulletins aux salariés par voie électronique (ADR-0010), clôture annuelle, formats d'import
propres à un logiciel de comptabilité (ADR-0011).

## Règles

| Identifiant  | Règle                                                                                                                                                                                                                                                | Source                                       | État        |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- | ----------- |
| PAIE-BRO-001 | Tant qu'une paie n'est pas validée, c'est un brouillon : le résultat est recalculé à chaque lecture depuis les fiches, les variables et les cumuls ; rien n'est figé.                                                                                | ADR-0006                                     | implémentée |
| PAIE-BRO-002 | Une paie retient les salariés présents au moins un jour sur le mois (entre date d'entrée et date de sortie) ; sans salarié présent, elle ne peut pas être validée.                                                                                   | —                                            | implémentée |
| PAIE-VAR-001 | Les éléments du mois d'un salarié — primes soumises, heures d'absence non rémunérée, remboursements — s'enregistrent indépendamment et renvoient aussitôt le bulletin recalculé ; une absence supérieure à la durée du contrat est refusée.          | —                                            | implémentée |
| PAIE-VAL-001 | La validation, datée du jour de paiement, enregistre pour chaque salarié un bulletin autoportant. Ensuite, ni les variables du mois ni les fiches ne peuvent le modifier, et une seconde validation est refusée.                                     | ADR-0006 ; C. trav. R. 3243-1, 11°           | implémentée |
| PAIE-CUM-001 | Les cumuls annuels d'un bulletin partent de ceux du dernier bulletin validé du même salarié dans l'année civile ; ils repartent de zéro en janvier.                                                                                                  | ADR-0003                                     | implémentée |
| PAIE-CUM-002 | Les paies se valident dans l'ordre, sans sauter de mois ; seule la dernière paie validée peut être rouverte.                                                                                                                                         | ADR-0006                                     | implémentée |
| PAIE-TDB-001 | Le tableau de bord propose le mois à traiter — celui qui suit la dernière paie validée, à défaut le mois en cours — et liste les paies validées avec le net versé et le coût total.                                                                  | —                                            | implémentée |
| PAIE-VIR-001 | Après validation, un ordre de virements SEPA (ISO 20022, `pain.001.001.03`) du net à payer de chaque salarié peut être téléchargé : date d'exécution au jour de paiement, catégorie « salaires », textes ramenés au jeu de caractères SEPA.          | ISO 20022 ; EPC132-08                        | implémentée |
| PAIE-VIR-002 | L'ordre de virements est refusé tant que l'IBAN de la structure ou celui d'un salarié à payer manque ; le refus nomme les salariés concernés, aucun n'est écarté en silence.                                                                         | —                                            | implémentée |
| PAIE-VIR-003 | Les IBAN de la structure et des salariés sont facultatifs et contrôlés par leur clé (ISO 13616) ; le fichier n'est accessible qu'au compte de la structure.                                                                                          | ISO 13616                                    | implémentée |
| PAIE-ECR-001 | Après validation, l'écriture comptable de la paie du mois se télécharge aux dix-huit colonnes du fichier des écritures comptables : une écriture équilibrée, datée du dernier jour du mois, dont le total au débit est le coût total de l'employeur. | LPF, art. A. 47 A-1 ; plan comptable général | implémentée |
| PAIE-ECR-002 | Les écritures ne sont accessibles qu'au compte de la structure.                                                                                                                                                                                      | —                                            | implémentée |
| PAIE-NOT-001 | La validation envoie au titulaire du compte un récapitulatif (nombre de bulletins, net à verser, coût total, date de paiement) sans donnée nominative de salarié ; un échec d'envoi n'empêche pas la validation.                                     | ADR-0010                                     | implémentée |

## Écriture comptable : plan de comptes par défaut

L'écriture regroupe tous les bulletins du mois. Les comptes sont ceux du plan comptable
général ; ils ne sont pas paramétrables dans cette version et **doivent être rapprochés du plan
de comptes de la structure avec la personne qui tient sa comptabilité**.

| Compte | Sens   | Contenu                                                                    |
| ------ | ------ | -------------------------------------------------------------------------- |
| 641100 | Débit  | Montant brut                                                               |
| 645100 | Débit  | Cotisations patronales recouvrées par l'Urssaf, réduction générale déduite |
| 645200 | Débit  | Part patronale de la complémentaire santé et de la prévoyance              |
| 645300 | Débit  | Part patronale de la retraite complémentaire et de l'Apec                  |
| 633100 | Débit  | Versement mobilité                                                         |
| 633300 | Débit  | Contribution à la formation professionnelle                                |
| 633500 | Débit  | Taxe d'apprentissage                                                       |
| 625100 | Débit  | Remboursements de frais saisis dans les éléments du mois                   |
| 421000 | Crédit | Net à payer                                                                |
| 431000 | Crédit | Urssaf : parts salariale et patronale, CSG et CRDS                         |
| 437200 | Crédit | Mutuelle et prévoyance                                                     |
| 437300 | Crédit | Retraite complémentaire et Apec                                            |
| 442100 | Crédit | Prélèvement à la source                                                    |

Limites : la réduction générale est imputée en totalité sur l'Urssaf, alors qu'une partie
s'impute en pratique sur la retraite complémentaire ; un compte dont le solde s'inverse est
porté dans l'autre sens plutôt qu'en montant négatif ; le paiement des salaires et des
cotisations (banque) n'est pas écrit.
