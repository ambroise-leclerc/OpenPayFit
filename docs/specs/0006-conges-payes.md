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

**Couvert** : acquisition légale en jours ouvrables ou en jours ouvrés, période de référence
du 1er juin au 31 mai ou fixée par la structure, acquisition réduite pendant un arrêt maladie,
jours de fractionnement, prise de congés acquis ou par anticipation, indemnité au plus
favorable du maintien de salaire et du dixième, indemnité compensatrice au départ du salarié,
indemnités de fin de contrat à durée déterminée, situation de départ d'un salarié déjà en
poste, rappel des compteurs sur le bulletin.

**Non couvert** — à traiter à la main tant qu'une règle ne le fait pas :

- maintien de salaire et indemnités journalières pendant la maladie, l'accident du travail ou
  la maternité : l'absence est seulement retenue ; ce que l'employeur doit maintenir se saisit
  en prime ;
- caisses de congés payés ; congés pour événements familiaux, congés conventionnels
  supplémentaires ; congé parental, grève et autres absences non assimilées, qui se saisissent
  comme une absence non rémunérée ;
- date limite de prise après un arrêt maladie et reports légaux de quinze mois (C. trav.
  L. 3141-19-1 à L. 3141-19-3) : le bulletin rappelle les compteurs, pas l'échéance ;
- cas particuliers de l'indemnité de fin de contrat (rupture
  anticipée, faute grave, refus d'un CDI) : la structure indique seulement si elle est due ;
- sortie en cours de mois : les jours non travaillés se saisissent en absence non rémunérée ;
- jours de fractionnement accordés autrement qu'à la fin de la période légale de prise.

## Règles

| Identifiant  | Règle                                                                                                                                                                                                                                                                                                                                                                                                              | Source                                                                                                        | État        |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- | ----------- |
| PAIE-CPA-001 | Chaque mois comportant au moins une heure payée ouvre droit à 2,5 jours ouvrables, dans la limite de 30 jours par période de référence ; la rémunération brute du mois s'ajoute à l'assiette du dixième de la période.                                                                                                                                                                                             | C. trav. L. 3141-3, L. 3141-24 I                                                                              | implémentée |
| PAIE-CPA-002 | Au 1er juin, les congés en cours d'acquisition deviennent les congés acquis, arrondis au nombre entier de jours supérieur ; les jours acquis non pris de la période close sont reportés et signalés par un avertissement.                                                                                                                                                                                          | C. trav. R. 3141-4, L. 3141-7                                                                                 | implémentée |
| PAIE-CPA-003 | Un congé donne lieu à une retenue pour absence et à une indemnité égale au plus favorable de deux montants : le maintien du salaire, valorisé à un vingt-sixième du salaire de base par jour ouvrable, et le dixième de la rémunération de la période de référence, à proportion des jours pris sur les jours acquis. Le congé ne réduit ni le plafond de la sécurité sociale ni le Smic de la réduction générale. | C. trav. L. 3141-24 ; service-public, F33359 ; BOSS, assiette générale, § 820, et allègements généraux, § 750 | implémentée |
| PAIE-CPA-004 | Les jours pris s'imputent sur les jours reportés, puis sur les congés acquis, puis par anticipation sur ceux en cours d'acquisition ; une prise au-delà des droits est signalée, sans être bloquée.                                                                                                                                                                                                                | C. trav. L. 3141-12 ; choix du logiciel pour l'ordre                                                          | implémentée |
| PAIE-CPA-005 | Les compteurs d'un salarié sont ceux de son dernier bulletin validé, d'une année civile sur l'autre ; avant le premier bulletin, ils partent de la situation de départ portée sur sa fiche, ou de zéro.                                                                                                                                                                                                            | ADR-0006                                                                                                      | implémentée |
| PAIE-CPA-006 | Un congé se saisit dans les éléments du mois par son premier jour, son dernier jour et le nombre de jours ouvrables décomptés ; une fin antérieure au début est refusée.                                                                                                                                                                                                                                           | C. trav. R. 3243-1, 12°                                                                                       | implémentée |
| PAIE-CPA-007 | Les heures d'arrêt pour maladie ou accident non professionnels acquièrent des congés au rythme de 2 jours ouvrables par mois, dans la limite de 24 jours par période, et leur salaire entre pour 80 % dans l'assiette du dixième. Les absences assimilées à du travail (accident du travail, maternité, paternité, adoption) acquièrent normalement et entrent pour la totalité.                                   | C. trav. L. 3141-5, L. 3141-5-1, L. 3141-24 I                                                                 | implémentée |
| PAIE-CPA-008 | En jours ouvrés, les droits sont les cinq sixièmes des droits en jours ouvrables : 2,08 jours par mois, 25 par an, 1,67 jour par mois de maladie ; un jour vaut 1/21,67 du salaire de base au maintien. L'arrondi au jour supérieur garantit des droits au moins égaux.                                                                                                                                            | service-public, F2258 et F33359                                                                               | implémentée |
| PAIE-CPA-009 | La période de référence s'ouvre au mois fixé par la structure, juin à défaut.                                                                                                                                                                                                                                                                                                                                      | C. trav. R. 3141-4, L. 3141-10                                                                                | implémentée |
| PAIE-CPA-010 | En novembre, si la structure applique le fractionnement, le salarié auquel il reste au moins 6 jours ouvrables du congé principal de 24 jours reçoit 2 jours supplémentaires, 1 jour s'il lui en reste de 3 à 5 ; ces jours se prennent en premier et sont signalés.                                                                                                                                               | C. trav. L. 3141-23                                                                                           | implémentée |
| PAIE-CPA-011 | La dernière paie d'un salarié verse une indemnité compensatrice pour tous les congés restants, ceux en cours d'acquisition arrondis au jour supérieur, au plus favorable du maintien et du dixième ; les compteurs sont soldés.                                                                                                                                                                                    | C. trav. L. 3141-28, L. 3141-7                                                                                | implémentée |
| PAIE-CPA-012 | À la fin d'un contrat à durée déterminée s'ajoutent, si elle est due, l'indemnité de fin de contrat de 10 % de la rémunération brute totale, et un plancher de l'indemnité de congés : le dixième de cette rémunération, indemnité de fin de contrat comprise, à proportion des jours non pris.                                                                                                                    | C. trav. L. 1243-8, L. 1242-16 ; service-public, F24661                                                       | implémentée |
| PAIE-CPA-013 | Une prime signalée comme annuelle et couvrant aussi les congés (treizième mois, prime de fin d'année) reste hors de l'assiette du dixième.                                                                                                                                                                                                                                                                         | service-public, F33359                                                                                        | implémentée |
| PAIE-CPA-014 | L'API déclenche le solde de fin de contrat sur la paie du mois où tombe la date de sortie, et reconstitue la rémunération totale du contrat à partir des bulletins déjà validés.                                                                                                                                                                                                                                   | —                                                                                                             | implémentée |
| IHM-PAI-007  | « Ajuster » distingue l'arrêt maladie, l'accident du travail ou la maternité, et l'absence non rémunérée, et permet de signaler une prime annuelle.                                                                                                                                                                                                                                                                | Principes de SPEC-0005                                                                                        | implémentée |
| BUL-MEN-004  | Le bulletin porte, pour chaque congé du mois, ses dates, la retenue et l'indemnité correspondante, et rappelle les compteurs : jours acquis à prendre, jours en cours d'acquisition, jours pris par anticipation.                                                                                                                                                                                                  | C. trav. R. 3243-1, 12°                                                                                       | implémentée |
| IHM-PAI-006  | « Ajuster » permet de poser un congé ; le nombre de jours ouvrables est proposé dès que les deux dates sont saisies, et reste modifiable.                                                                                                                                                                                                                                                                          | Principes de SPEC-0005                                                                                        | implémentée |
| IHM-FMT-002  | Le nombre proposé compte tous les jours du premier au dernier jour d'absence, dimanches exclus — samedis aussi en jours ouvrés ; les jours fériés chômés sont à retirer par l'utilisateur.                                                                                                                                                                                                                         | Fiche service-public sur le décompte à temps partiel                                                          | implémentée |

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
- **Assiette du dixième.** Tout le brut du mois y entre, sauf les primes que l'utilisateur
  signale comme annuelles. Une prime annuelle non signalée surévalue donc l'assiette.
- **Mois partiellement en arrêt maladie.** L'acquisition est partagée à proportion des heures :
  2,5 jours pour la part travaillée, 2 jours pour la part en arrêt. La loi permet aussi de
  ne rien retirer à un salarié qui justifie de 48 semaines de travail ; le logiciel ne le sait
  pas et peut donc accorder un peu moins que le décompte le plus favorable. C'est le seul cas
  où il n'est pas certain de ne pas léser le salarié : à contrôler en fin de période.
- **Jours ouvrés.** L'équivalence de 2,08 jours par mois et le diviseur de 21,67 sont des
  usages (cinq sixièmes des valeurs en jours ouvrables, 5 jours sur 52 semaines rapportés à
  12 mois) ; seules les équivalences 25 pour 30 et la condition de droits au moins égaux sont
  citées par service-public. Les seuils du fractionnement y sont convertis de la même façon.
- **Fractionnement.** La loi l'attache aux jours pris hors de la période du 1er mai au
  31 octobre ; le logiciel l'attribue en novembre d'après les jours du congé principal non
  encore pris, sans attendre qu'ils le soient.
- **Fin de contrat.** La comparaison du maintien et du dixième porte sur l'ensemble des jours
  restants. Pour un contrat à durée déterminée, la rémunération totale est celle que le
  logiciel a suivie, complétée par le montant porté sur la fiche pour la période antérieure.
- **Congés non pris.** En principe perdus à la fin de la période de prise sauf accord, mais pas
  s'ils n'ont pas pu être pris du fait de l'employeur : le logiciel les reporte et avertit,
  plutôt que de les supprimer.
- **Situation de départ sans rémunération de référence.** Si le brut de la période n'est pas
  renseigné sur la fiche, le dixième vaut zéro et l'indemnité est celle du maintien.
