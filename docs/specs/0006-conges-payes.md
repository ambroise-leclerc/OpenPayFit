---
numero: 0006
titre: Congés payés
statut: en vigueur
date: 2026-12-23
---

# SPEC-0006 — Congés payés

## Objet

La personne qui tient la paie doit pouvoir poser un congé en indiquant ses dates, sans calculer
elle-même l'indemnité ni tenir un tableau de compteurs à part. Le bulletin porte les dates du
congé et le montant de l'indemnité, comme l'exige le code du travail.

## Périmètre

**Couvert** : acquisition légale en jours ouvrables, période de référence du 1er juin au
31 mai, prise de congés acquis ou par anticipation, indemnité au plus favorable du maintien de
salaire et du dixième, situation de départ d'un salarié déjà en poste, rappel des compteurs
sur le bulletin.

**Non couvert** — à traiter à la main tant qu'une règle ne le fait pas :

- décompte en jours ouvrés, période de référence fixée par accord, caisses de congés payés ;
- acquisition réduite pendant la maladie non professionnelle (2 jours par mois, C. trav.
  L. 3141-5-1) et, plus largement, distinction entre absences assimilées ou non à du travail
  effectif ;
- jours de fractionnement (L. 3141-23), congés pour événements familiaux, congés
  conventionnels supplémentaires ;
- indemnité compensatrice de fin de contrat (L. 3141-28), indemnité de 10 % des contrats à
  durée déterminée (L. 1242-16) ;
- exclusion de l'assiette du dixième des primes annuelles qui couvrent travail et congés
  (treizième mois, prime de fin d'année) ;
- information du salarié après un arrêt maladie (L. 3141-19-3) et reports légaux de quinze mois.

## Règles

| Identifiant  | Règle                                                                                                                                                                                                                                                                                                                                                                                                              | Source                                                                                                        | État        |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- | ----------- |
| PAIE-CPA-001 | Chaque mois comportant au moins une heure payée ouvre droit à 2,5 jours ouvrables, dans la limite de 30 jours par période de référence ; la rémunération brute du mois s'ajoute à l'assiette du dixième de la période.                                                                                                                                                                                             | C. trav. L. 3141-3, L. 3141-24 I                                                                              | implémentée |
| PAIE-CPA-002 | Au 1er juin, les congés en cours d'acquisition deviennent les congés acquis, arrondis au nombre entier de jours supérieur ; les jours acquis non pris de la période close sont reportés et signalés par un avertissement.                                                                                                                                                                                          | C. trav. R. 3141-4, L. 3141-7                                                                                 | implémentée |
| PAIE-CPA-003 | Un congé donne lieu à une retenue pour absence et à une indemnité égale au plus favorable de deux montants : le maintien du salaire, valorisé à un vingt-sixième du salaire de base par jour ouvrable, et le dixième de la rémunération de la période de référence, à proportion des jours pris sur les jours acquis. Le congé ne réduit ni le plafond de la sécurité sociale ni le Smic de la réduction générale. | C. trav. L. 3141-24 ; service-public, F33359 ; BOSS, assiette générale, § 820, et allègements généraux, § 750 | implémentée |
| PAIE-CPA-004 | Les jours pris s'imputent sur les jours reportés, puis sur les congés acquis, puis par anticipation sur ceux en cours d'acquisition ; une prise au-delà des droits est signalée, sans être bloquée.                                                                                                                                                                                                                | C. trav. L. 3141-12 ; choix du logiciel pour l'ordre                                                          | implémentée |
| PAIE-CPA-005 | Les compteurs d'un salarié sont ceux de son dernier bulletin validé, d'une année civile sur l'autre ; avant le premier bulletin, ils partent de la situation de départ portée sur sa fiche, ou de zéro.                                                                                                                                                                                                            | ADR-0006                                                                                                      | implémentée |
| PAIE-CPA-006 | Un congé se saisit dans les éléments du mois par son premier jour, son dernier jour et le nombre de jours ouvrables décomptés ; une fin antérieure au début est refusée.                                                                                                                                                                                                                                           | C. trav. R. 3243-1, 12°                                                                                       | implémentée |
| BUL-MEN-004  | Le bulletin porte, pour chaque congé du mois, ses dates, la retenue et l'indemnité correspondante, et rappelle les compteurs : jours acquis à prendre, jours en cours d'acquisition, jours pris par anticipation.                                                                                                                                                                                                  | C. trav. R. 3243-1, 12°                                                                                       | implémentée |
| IHM-PAI-006  | « Ajuster » permet de poser un congé ; le nombre de jours ouvrables est proposé dès que les deux dates sont saisies, et reste modifiable.                                                                                                                                                                                                                                                                          | Principes de SPEC-0005                                                                                        | implémentée |
| IHM-FMT-002  | Le nombre proposé compte tous les jours du premier au dernier jour d'absence, dimanches exclus ; les jours fériés chômés sont à retirer par l'utilisateur.                                                                                                                                                                                                                                                         | Fiche service-public sur le décompte à temps partiel                                                          | implémentée |

## Choix du logiciel, là où les textes laissent une marge

Les sources officielles ont été lues le 23 décembre 2026 sur `code.travail.gouv.fr` (articles
du code du travail), `service-public.gouv.fr` (F2258, F33359, F24661) et `boss.gouv.fr`.
Légifrance refuse les accès automatisés.

- **Absence non rémunérée.** Elle n'est pas assimilée à du travail effectif, mais la loi admet
  trois décomptes (au mois, par quatre semaines, par vingt-quatre jours) et retient le plus
  favorable ; l'absence ne peut pas réduire les droits plus que proportionnellement
  (L. 3141-4, L. 3141-6). Le logiciel ne connaît que le mois : il accorde les 2,5 jours dès
  qu'une heure est payée et le signale. Ce choix ne lèse jamais le salarié ; il peut coûter
  à l'employeur jusqu'à 2,5 jours par mois d'absence partielle.
- **Valeur d'un jour au maintien.** Service-public admet l'horaire réel, le nombre réel ou le
  nombre moyen de jours ouvrables du mois. Le logiciel retient le nombre moyen : 26 jours, soit
  6 jours sur 52 semaines rapportés à 12 mois. Ce chiffre d'usage n'est cité par aucune source
  officielle lue.
- **Moment de la comparaison.** Aucune source officielle ne le fixe. Le logiciel compare à
  chaque prise, ce qui donne au salarié au moins autant qu'une régularisation en fin de période.
- **Assiette du dixième.** Tout le brut du mois y entre, primes comprises. Les primes annuelles
  qui couvrent aussi les congés devraient en être exclues : l'assiette peut donc être surévaluée.
- **Congés non pris.** En principe perdus à la fin de la période de prise sauf accord, mais pas
  s'ils n'ont pas pu être pris du fait de l'employeur : le logiciel les reporte et avertit,
  plutôt que de les supprimer.
- **Situation de départ sans rémunération de référence.** Si le brut de la période n'est pas
  renseigné sur la fiche, le dixième vaut zéro et l'indemnité est celle du maintien.
