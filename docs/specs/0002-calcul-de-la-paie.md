---
numero: 0002
titre: Calcul de la paie
statut: en vigueur
date: 2026-12-23
---

# SPEC-0002 — Calcul de la paie

## Objet

À partir de la fiche d'un salarié, des paramètres de sa structure et des éléments du mois,
produire toutes les lignes d'un bulletin : rémunération brute, cotisations, nets, impôt, coût
pour l'employeur. Le calcul est celui du paquet `@openpayfit/paie` (ADR-0003, ADR-0004).

## Périmètre

**Couvert** : salarié du régime général, en France métropolitaine hors Alsace-Moselle, employé
par une structure de droit privé (association ou entreprise) ; non-cadre ou cadre ; CDI ou CDD ;
temps plein ou temps partiel ; salaire mensualisé, primes soumises, absence non rémunérée,
remboursements non soumis ; complémentaire santé collective à cotisation forfaitaire ;
prélèvement à la source au taux transmis ou au taux neutre.

**Non couvert** — le logiciel ne doit pas être utilisé pour ces situations tant qu'une règle ne
les traite pas :

- heures supplémentaires et complémentaires (majorations, exonérations salariales et fiscales) ;
- congés payés (acquisition, prise, indemnité), maladie, maternité, indemnités journalières ;
- entrée ou sortie en cours de mois autrement que par la saisie des heures d'absence ; solde de
  tout compte, indemnités de rupture, prime de précarité ;
- apprentis, contrats aidés, stagiaires, mandataires ; contrat d'engagement éducatif et bases
  forfaitaires propres aux associations sportives et de jeunesse ;
- Alsace-Moselle, outre-mer, exonérations zonées, aide à domicile ; régimes spéciaux ;
- avantages en nature, titres-restaurant, intéressement ; saisies sur salaire ;
- bonus-malus de la contribution d'assurance chômage ; contribution CPF-CDD de 1 % ;
- taxe sur les salaires (due par la plupart des associations, calculée à l'année : abattement de
  24 256 € en 2026) et solde annuel de la taxe d'apprentissage ;
- abattement du prélèvement à la source pour les contrats courts ;
- reprise des cumuls en cours d'année : une structure qui démarre après janvier voit ses
  plafonds et sa réduction générale régularisés à partir de sa première paie seulement ;
- déclaration sociale nominative (ADR-0007).

## Règles

### Rémunération et assiettes

| Identifiant  | Règle                                                                                                                                                                                                                                            | Source                                    | État        |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------- | ----------- |
| PAIE-MNT-001 | Montants en centimes entiers ; chaque cotisation est arrondie au centime le plus proche, la demie vers le haut ; un total est la somme de lignes arrondies.                                                                                      | ADR-0004 ; CSS L. 133-10                  | implémentée |
| PAIE-BRU-001 | Le brut du mois est le salaire de base, plus les primes soumises, moins la retenue pour absence.                                                                                                                                                 | CSS L. 242-1                              | implémentée |
| PAIE-BRU-002 | La retenue pour absence non rémunérée vaut salaire de base × heures d'absence ÷ heures mensuelles du contrat.                                                                                                                                    | Simplification : horaire mensualisé       | implémentée |
| PAIE-BRU-003 | Une saisie incohérente (durée nulle, absence supérieure à la durée du contrat, brut négatif) est refusée avec un message explicite.                                                                                                              | —                                         | implémentée |
| PAIE-PLA-001 | Le plafond mensuel est réduit à proportion des heures rémunérées rapportées à la durée légale (151,67 h), sans jamais dépasser le plafond entier.                                                                                                | CSS R. 242-2                              | implémentée |
| PAIE-TRA-001 | Les tranches (1 : jusqu'à 1 plafond ; 2 : de 1 à 8 plafonds ; chômage et abattement CSG : jusqu'à 4 plafonds) sont calculées sur les cumuls de brut et de plafond depuis janvier ; l'assiette du mois est la différence avec le cumul précédent. | CSS R. 242-2 (régularisation progressive) | implémentée |

### Cotisations

| Identifiant  | Règle                                                                                                                                                                                                                                                                              | Source                                    | État        |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- | ----------- |
| PAIE-COT-001 | Les taux du régime général sont ceux du barème en vigueur (annexe).                                                                                                                                                                                                                | Urssaf, taux du secteur privé             | implémentée |
| PAIE-COT-002 | Tant que le brut cumulé ne dépasse pas le plafond cumulé : ni tranche 2, ni contribution d'équilibre technique.                                                                                                                                                                    | Agirc-Arrco                               | implémentée |
| PAIE-COT-003 | Au-delà du plafond : retraite complémentaire et contribution d'équilibre général par tranche ; contribution d'équilibre technique sur les tranches 1 et 2 ; FNAL des moins de 50 salariés limité à la tranche 1.                                                                   | Agirc-Arrco ; Urssaf                      | implémentée |
| PAIE-COT-004 | Un cadre cotise en outre à l'Apec (jusqu'à 4 plafonds) et son employeur à la prévoyance, calculée au minimum de 1,50 % de la tranche 1 avec un avertissement invitant à l'ajuster au contrat.                                                                                      | ANI du 17/11/2017                         | implémentée |
| PAIE-COT-005 | Les charges patronales suivent l'effectif et les assujettissements : formation 0,55 % puis 1 % à partir de 11 salariés ; FNAL 0,10 % sur la tranche 1 puis 0,50 % sur le brut à partir de 50 ; taxe d'apprentissage et versement mobilité seulement si la structure y est soumise. | BOSS, formation et apprentissage ; Urssaf | implémentée |
| PAIE-COT-006 | Le forfait social de 8 % sur la part patronale de prévoyance complémentaire n'est dû qu'à partir de 11 salariés.                                                                                                                                                                   | Urssaf, forfait social                    | implémentée |
| PAIE-CSG-001 | CSG et CRDS portent sur 98,25 % du brut dans la limite de 4 plafonds, 100 % au-delà, majorés sans abattement des contributions patronales de protection complémentaire.                                                                                                            | BOSS, assiette générale, CSG              | implémentée |
| PAIE-COT-007 | Les heures supplémentaires et complémentaires sont majorées et ouvrent droit aux exonérations correspondantes.                                                                                                                                                                     | C. trav. L. 3121-36 ; CSS L. 241-17       | prévue      |

### Réduction générale dégressive

| Identifiant  | Règle                                                                                                                                                                                                                     | Source                                   | État        |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | ----------- |
| PAIE-RGD-001 | Coefficient = Tmin + Tdelta × [½ × (3 × Smic ÷ brut − 1)]^1,75, arrondi à quatre décimales, plafonné à Tmin + Tdelta, nul dès que le brut atteint 3 Smic. Tmin = 0,02 ; Tdelta = 0,3781 (moins de 50 salariés) ou 0,3821. | BOSS, allègements généraux, § 360 à 440  | implémentée |
| PAIE-RGD-002 | Le taux accidents du travail n'est couvert qu'à hauteur de 0,49 % : un taux inférieur réduit Tdelta d'autant.                                                                                                             | BOSS, allègements généraux, § 320 et 450 | implémentée |
| PAIE-RGD-003 | La réduction se calcule sur les cumuls annuels de brut et de Smic ; le montant du mois est la différence avec la réduction déjà accordée.                                                                                 | BOSS, allègements généraux, § 1070       | implémentée |
| PAIE-RGD-004 | La régularisation peut être négative : une prime qui fait baisser le coefficient reprend une partie de la réduction des mois précédents.                                                                                  | BOSS, allègements généraux, § 1070       | implémentée |

### Nets, impôt et coût

| Identifiant  | Règle                                                                                                                                                                                               | Source                                            | État        |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- | ----------- |
| PAIE-NET-001 | Montant net social = brut − cotisations et contributions salariales obligatoires, mutuelle collective comprise. En 2026, les contributions patronales de protection complémentaire n'y entrent pas. | BOSS, montant net social (version du 12/03/2025)  | implémentée |
| PAIE-NET-002 | Net imposable = brut − cotisations salariales déductibles + part patronale de la complémentaire santé ; la CSG non déductible et la CRDS ne sont pas déduites.                                      | CGI art. 83                                       | implémentée |
| PAIE-NET-003 | Net à payer avant impôt = net social + remboursements non soumis ; net à payer = ce montant − impôt prélevé.                                                                                        | Arrêté du 25/02/2016 modifié                      | implémentée |
| PAIE-NET-004 | Total versé par l'employeur = brut + cotisations patronales − allègements + remboursements.                                                                                                         | C. trav. R. 3243-1, 14°                           | implémentée |
| PAIE-PAS-001 | L'impôt prélevé vaut net imposable × taux transmis par l'administration.                                                                                                                            | CGI art. 204 H                                    | implémentée |
| PAIE-PAS-002 | Sans taux transmis, le taux neutre de la grille mensuelle de métropole s'applique, et le bulletin l'indique.                                                                                        | BOFiP BOI-BAREME-000037                           | implémentée |
| PAIE-NET-005 | À compter des revenus de 2027, le net social intègre les contributions patronales de protection complémentaire.                                                                                     | BOSS, montant net social (version d'octobre 2026) | prévue      |

### Barèmes

| Identifiant  | Règle                                                                                                                                                               | Source                                               | État        |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- | ----------- |
| PAIE-BAR-001 | Le barème appliqué est le plus récent dont la date d'effet n'est pas postérieure à la période ; une période antérieure au premier barème est refusée.               | ADR-0003                                             | implémentée |
| PAIE-BAR-002 | En 2026, la réduction générale retient le Smic du 1er janvier toute l'année, alors que le contrôle du salaire minimum suit les revalorisations de juin et décembre. | Décret n° 2026-509 du 12/06/2026 ; BOSS § 360        | implémentée |
| PAIE-BAR-003 | L'API signale une période sans barème par une erreur lisible (422), pas par une panne.                                                                              | —                                                    | implémentée |
| PAIE-BAR-004 | Barème 2027 : plafond mensuel de 4 075 € annoncé, réduction générale sur le minimum de branche.                                                                     | BOSS, communiqué du 16/10/2026 ; décret n° 2026-1037 | prévue      |

## Annexe — paramètres du barème 2026

Valeurs relevées sur les sites officiels les 22 et 23 décembre 2026.

| Paramètre                              | Valeur                                       | Effet                                              |
| -------------------------------------- | -------------------------------------------- | -------------------------------------------------- |
| Plafond mensuel de la sécurité sociale | 4 005 €                                      | 01/01/2026                                         |
| Smic horaire                           | 12,02 € ; 12,31 € ; 12,51 €                  | 01/01 ; 01/06 ; 01/12/2026                         |
| Maladie (employeur)                    | 13 %                                         | 01/01/2026 — le taux réduit de 7 % est supprimé    |
| Vieillesse plafonnée                   | 6,90 % + 8,55 %                              |                                                    |
| Vieillesse déplafonnée                 | 0,40 % + 2,11 %                              | 01/01/2026                                         |
| Allocations familiales                 | 5,25 %                                       | 01/01/2026 — le taux réduit de 3,45 % est supprimé |
| Chômage ; AGS                          | 4,00 % ; 0,25 %                              | jusqu'à 4 plafonds                                 |
| CSA ; dialogue social                  | 0,30 % ; 0,016 %                             |                                                    |
| Retraite complémentaire                | T1 : 3,15 % + 4,72 % ; T2 : 8,64 % + 12,95 % |                                                    |
| Contribution d'équilibre général       | T1 : 0,86 % + 1,29 % ; T2 : 1,08 % + 1,62 %  |                                                    |
| Contribution d'équilibre technique     | 0,14 % + 0,21 %                              | si brut > plafond                                  |
| Apec                                   | 0,024 % + 0,036 %                            | cadres                                             |
| CSG déductible ; non déductible ; CRDS | 6,80 % ; 2,40 % ; 0,50 %                     |                                                    |
| Taxe d'apprentissage (part principale) | 0,59 %                                       | associations soumises depuis le 01/03/2026         |
| Taux neutre du prélèvement à la source | grille du 01/05/2025, puis du 01/05/2026     |                                                    |

Sources : `urssaf.fr` (plafonds, Smic, taux du secteur privé), `boss.gouv.fr` (allègements
généraux, assiette générale, formation et apprentissage, montant net social),
`service-public.gouv.fr` (F2302, F24542), `bofip.impots.gouv.fr` (BOI-BAREME-000037). Les
adresses exactes figurent dans `packages/paie/src/baremes/2026.ts`.

**Points à confirmer avant un usage réel.** Les parts patronales de l'Agirc-Arrco pour la
tranche 2, la contribution d'équilibre technique et l'Apec, ainsi que le taux de prévoyance des
cadres, n'ont pas pu être lus sur le site de l'organisme ni sur Légifrance, inaccessibles lors
du relevé : elles proviennent de sources concordantes mais indirectes. Le total employeur de la
tranche 1 (6,01 %), lui, est confirmé par le BOSS.

**Contrôle par des exemples officiels.** Les tests retrouvent les coefficients publiés : 0,3981
et 0,4021 au Smic, 0,0611 et 0,0615 pour 42 000 € par an, 0,1998 à 1,3 Smic, et la réduction
annuelle de 8 708,99 € d'un Smic à temps plein (à moins d'un euro près, l'écart venant de
l'arrondi du Smic mensuel). Aucun bulletin n'a encore été comparé à celui d'un logiciel de paie
du marché ni relu par un professionnel de la paie.
