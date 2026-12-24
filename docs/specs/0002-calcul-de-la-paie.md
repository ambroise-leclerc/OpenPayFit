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
heures supplémentaires et complémentaires saisies par taux de majoration,
remboursements non soumis ; complémentaire santé collective à cotisation forfaitaire ;
prélèvement à la source au taux transmis ou au taux neutre.

**Non couvert** — le logiciel ne doit pas être utilisé pour ces situations tant qu'une règle ne
les traite pas :

- heures supplémentaires : décompte hebdomadaire, contingent, repos compensateur, forfait en
  jours, rachat de jours de repos, report de la réduction salariale non imputée, maintien de la
  déduction de 1,50 € après franchissement du seuil de 20 salariés ;
- maladie, maternité, indemnités journalières ; pour les congés payés, voir SPEC-0006 et ses
  propres exclusions ;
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

| Identifiant  | Règle                                                                                                                                                                                                                                                                                                                             | Source                                                                                        | État        |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | ----------- |
| PAIE-COT-001 | Les taux du régime général sont ceux du barème en vigueur (annexe).                                                                                                                                                                                                                                                               | Urssaf, taux du secteur privé                                                                 | implémentée |
| PAIE-COT-002 | Tant que le brut cumulé ne dépasse pas le plafond cumulé : ni tranche 2, ni contribution d'équilibre technique.                                                                                                                                                                                                                   | Agirc-Arrco                                                                                   | implémentée |
| PAIE-COT-003 | Au-delà du plafond : retraite complémentaire et contribution d'équilibre général par tranche ; contribution d'équilibre technique sur les tranches 1 et 2 ; FNAL des moins de 50 salariés limité à la tranche 1.                                                                                                                  | Agirc-Arrco ; Urssaf                                                                          | implémentée |
| PAIE-COT-004 | Un cadre cotise en outre à l'Apec (jusqu'à 4 plafonds) et son employeur à la prévoyance, calculée au minimum de 1,50 % de la tranche 1 avec un avertissement invitant à l'ajuster au contrat.                                                                                                                                     | ANI du 17/11/2017                                                                             | implémentée |
| PAIE-COT-005 | Les charges patronales suivent l'effectif et les assujettissements : formation 0,55 % puis 1 % à partir de 11 salariés ; FNAL 0,10 % sur la tranche 1 puis 0,50 % sur le brut à partir de 50 ; taxe d'apprentissage et versement mobilité seulement si la structure y est soumise.                                                | BOSS, formation et apprentissage ; Urssaf                                                     | implémentée |
| PAIE-COT-006 | Le forfait social de 8 % sur la part patronale de prévoyance complémentaire n'est dû qu'à partir de 11 salariés.                                                                                                                                                                                                                  | Urssaf, forfait social                                                                        | implémentée |
| PAIE-CSG-001 | CSG et CRDS portent sur 98,25 % du brut dans la limite de 4 plafonds, 100 % au-delà, majorés sans abattement des contributions patronales de protection complémentaire.                                                                                                                                                           | BOSS, assiette générale, CSG                                                                  | implémentée |
| PAIE-HSU-001 | Les heures supplémentaires (temps plein) ou complémentaires (temps partiel) du mois sont payées au taux horaire du salaire de base, hors primes, majoré du taux saisi ; une majoration inférieure à 10 % est refusée. À défaut d'accord : 25 % puis 50 % ; 10 % puis 25 % à temps partiel.                                        | C. trav. L. 3121-36, L. 3121-33, L. 3123-29, L. 3123-21 ; BOSS, heures supplémentaires, § 310 | implémentée |
| PAIE-HSU-002 | Chaque heure majorée ajoute une heure de Smic au numérateur de la réduction générale, sans la majoration ; pour un temps partiel, elle relève le plafond de la sécurité sociale dans la limite du temps plein.                                                                                                                    | BOSS, allègements généraux, § 650                                                             | implémentée |
| PAIE-HSU-003 | La rémunération des heures majorées ouvre droit à une réduction de cotisations salariales au taux moyen des cotisations de vieillesse (base et complémentaire) du mois, plafonné à 11,31 % ; elle est limitée à la vieillesse de base due pour le mois et figure après les cotisations.                                           | CSS L. 241-17 ; BOSS, heures supplémentaires, § 260, 360, 370, 400                            | implémentée |
| PAIE-HSU-004 | Les heures supplémentaires d'un temps plein ouvrent droit à une déduction patronale de 1,50 € par heure en dessous de 20 salariés, 0,50 € à partir de 20, appliquée après la réduction générale et limitée aux cotisations patronales recouvrées par l'Urssaf pour le salarié ; les heures complémentaires n'y ouvrent pas droit. | CSS L. 241-18, L. 241-18-1 ; BOSS, § 520, 570, 690, 710 ; urssaf.fr                           | implémentée |
| PAIE-HSU-005 | La rémunération des heures majorées est exonérée d'impôt sur le revenu : elle sort du net imposable, et la CSG qui s'y rapporte devient entièrement non déductible (ligne distincte à 9,70 %). Le bulletin porte le montant net exonéré du mois et de l'année.                                                                    | CGI art. 81 quater ; DGFiP, cahier des charges « salaires et honoraires », p. 67-68           | implémentée |
| PAIE-HSU-006 | L'exonération d'impôt cesse au-delà de 8 037 € bruts d'heures majorées dans l'année (7 500 € nets imposables) chez l'employeur ; l'excédent est imposable et signalé. La réduction de cotisations n'est pas concernée par ce plafond.                                                                                             | CGI art. 81 quater ; DGFiP, même document                                                     | implémentée |
| PAIE-HSU-007 | Les heures majorées se saisissent dans les éléments du mois ; des éléments enregistrés avant l'existence de ce champ restent lisibles.                                                                                                                                                                                            | —                                                                                             | implémentée |

### Réduction générale dégressive

| Identifiant  | Règle                                                                                                                                                                                                                     | Source                                   | État        |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | ----------- |
| PAIE-RGD-001 | Coefficient = Tmin + Tdelta × [½ × (3 × Smic ÷ brut − 1)]^1,75, arrondi à quatre décimales, plafonné à Tmin + Tdelta, nul dès que le brut atteint 3 Smic. Tmin = 0,02 ; Tdelta = 0,3781 (moins de 50 salariés) ou 0,3821. | BOSS, allègements généraux, § 360 à 440  | implémentée |
| PAIE-RGD-002 | Le taux accidents du travail n'est couvert qu'à hauteur de 0,49 % : un taux inférieur réduit Tdelta d'autant.                                                                                                             | BOSS, allègements généraux, § 320 et 450 | implémentée |
| PAIE-RGD-003 | La réduction se calcule sur les cumuls annuels de brut et de Smic ; le montant du mois est la différence avec la réduction déjà accordée.                                                                                 | BOSS, allègements généraux, § 1070       | implémentée |
| PAIE-RGD-004 | La régularisation peut être négative : une prime qui fait baisser le coefficient reprend une partie de la réduction des mois précédents.                                                                                  | BOSS, allègements généraux, § 1070       | implémentée |

### Nets, impôt et coût

| Identifiant  | Règle                                                                                                                                                                                                                                           | Source                                                                                            | État        |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ----------- |
| PAIE-NET-001 | Montant net social = brut − cotisations et contributions salariales obligatoires, mutuelle collective comprise. En 2026, les contributions patronales de protection complémentaire n'y entrent pas.                                             | BOSS, montant net social (version du 12/03/2025)                                                  | implémentée |
| PAIE-NET-002 | Net imposable = brut − cotisations salariales déductibles + part patronale de la complémentaire santé ; la CSG non déductible et la CRDS ne sont pas déduites.                                                                                  | CGI art. 83                                                                                       | implémentée |
| PAIE-NET-003 | Net à payer avant impôt = net social + remboursements non soumis ; net à payer = ce montant − impôt prélevé.                                                                                                                                    | Arrêté du 25/02/2016 modifié                                                                      | implémentée |
| PAIE-NET-004 | Total versé par l'employeur = brut + cotisations patronales − allègements + remboursements.                                                                                                                                                     | C. trav. R. 3243-1, 14°                                                                           | implémentée |
| PAIE-PAS-001 | L'impôt prélevé vaut net imposable × taux transmis par l'administration.                                                                                                                                                                        | CGI art. 204 H                                                                                    | implémentée |
| PAIE-PAS-002 | Sans taux transmis, le taux neutre de la grille mensuelle de métropole s'applique, et le bulletin l'indique.                                                                                                                                    | BOFiP BOI-BAREME-000037                                                                           | implémentée |
| PAIE-NET-005 | À compter des paies de janvier 2027, le montant net social ajoute les contributions patronales de protection sociale complémentaire (complémentaire santé, prévoyance) ; les parts salariales restent déduites. Le net à payer n'en dépend pas. | Décret n° 2026-1129 du 2/12/2026 ; BOSS, montant net social, question 13 ; service-public, A19192 | implémentée |

### Barèmes

| Identifiant  | Règle                                                                                                                                                                                                                                                           | Source                                                                                        | État        |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | ----------- |
| PAIE-BAR-001 | Le barème appliqué est le plus récent dont la date d'effet n'est pas postérieure à la période ; une période antérieure au premier barème est refusée.                                                                                                           | ADR-0003                                                                                      | implémentée |
| PAIE-BAR-002 | En 2026, la réduction générale retient le Smic du 1er janvier toute l'année, alors que le contrôle du salaire minimum suit les revalorisations de juin et décembre.                                                                                             | Décret n° 2026-509 du 12/06/2026 ; BOSS § 360                                                 | implémentée |
| PAIE-BAR-003 | L'API signale une période sans barème par une erreur lisible (422), pas par une panne.                                                                                                                                                                          | —                                                                                             | implémentée |
| PAIE-BAR-004 | Barème du 1er janvier 2027 : plafond mensuel de 4 075 € ; Smic maintenu à 12,51 € ; taux Agirc-Arrco et Apec inchangés ; grille du taux neutre du 1er mai 2026 maintenue. Les valeurs non publiées sont reconduites de 2026 et le barème se déclare provisoire. | Arrêté du 18/11/2026 (JO du 28/11) ; circulaire Agirc-Arrco 2026-4-SG-DRJ ; BOI-BAREME-000037 | implémentée |
| PAIE-BAR-005 | Toute paie calculée avec un barème provisoire le signale par un avertissement visible avant validation.                                                                                                                                                         | Règle de travail n° 2                                                                         | implémentée |
| PAIE-BAR-006 | Réduction générale 2027 : Smic de référence, Tmin, Tdelta et seuil de sortie à reprendre du décret attendu ; taux des cotisations recouvrées par l'Urssaf à confirmer sur la page « taux » 2027.                                                                | À confirmer : aucun texte publié au 23/12/2026                                                | prévue      |
| PAIE-BAR-007 | Nouvelle grille du taux neutre de la loi de finances pour 2027, applicable le premier jour du troisième mois suivant sa promulgation.                                                                                                                           | Texte adopté n° 413 du 18/12/2026, non promulgué                                              | prévue      |
| PAIE-BAR-008 | Pour les branches dont le minimum est inférieur au Smic, la réduction générale se calcule sur le salaire minimum de branche des salariés sans qualification.                                                                                                    | Décret n° 2026-1037 du 6/11/2026 ; arrêté listant les branches attendu avant le 31/01/2027    | prévue      |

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

**Points confirmés depuis.** Les taux de l'Agirc-Arrco (tranches 1 et 2, contributions
d'équilibre général et technique) et de l'Apec, parts salariale et patronale, ont été lus dans
la circulaire Agirc-Arrco 2026-4-SG-DRJ du 19 novembre 2026. **Reste à confirmer** : le taux de
prévoyance des cadres (1,50 % de la tranche 1), qui dépend du contrat de la structure.

**Contrôle par des exemples officiels.** Les tests retrouvent les coefficients publiés : 0,3981
et 0,4021 au Smic, 0,0611 et 0,0615 pour 42 000 € par an, 0,1998 à 1,3 Smic, et la réduction
annuelle de 8 708,99 € d'un Smic à temps plein (à moins d'un euro près, l'écart venant de
l'arrondi du Smic mensuel). Aucun bulletin n'a encore été comparé à celui d'un logiciel de paie
du marché ni relu par un professionnel de la paie.

## Annexe — barème 2027, état au 23 décembre 2026

Légifrance refuse les accès automatisés : les textes ci-dessous ont été lus tels que les
reprennent le BOSS, l'Urssaf, service-public, le BOFiP, l'Agirc-Arrco et l'Assemblée nationale.
Ni la loi de financement de la sécurité sociale ni la loi de finances pour 2027 n'étaient
promulguées à cette date.

| Paramètre                               | Valeur retenue au 01/01/2027                             | État                                                                                              |
| --------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Plafond mensuel de la sécurité sociale  | 4 075 € (48 900 € par an)                                | Publié : arrêté du 18/11/2026                                                                     |
| Smic horaire                            | 12,51 €                                                  | Valeur du 01/12/2026 ; aucun décret pour le 01/01/2027 en métropole — à recontrôler avant la paie |
| Retraite complémentaire, CEG, CET, Apec | inchangés                                                | Publié : circulaire Agirc-Arrco « Paramètres 2027 »                                               |
| Montant net social                      | part patronale de protection complémentaire ajoutée      | Publié : décret n° 2026-1129                                                                      |
| Taux neutre                             | grille du 01/05/2026                                     | Nouvelle grille votée, applicable au plus tôt le 01/03/2027 (`PAIE-BAR-007`)                      |
| Cotisations recouvrées par l'Urssaf     | taux de 2026 reconduits                                  | **Non publié** : la page des taux est encore datée du 01/01/2026                                  |
| Réduction générale                      | paramètres de 2026 reconduits, Smic de référence 12,02 € | **Non publié** : le décret de 2026 ne vaut que pour 2026 (`PAIE-BAR-006`)                         |

Conséquence : le barème `2027-01` est **provisoire**, et chaque paie de 2027 l'indique. Le
choix de reconduire le Smic de référence de 12,02 € pour la réduction générale est prudent :
s'il est relevé, la réduction accordée aura été trop faible, jamais trop forte. Une correction
du barème ne recalcule pas les bulletins déjà validés ; l'écart se régularise sur les mois
suivants pour les seuls paramètres cumulés.

Heures supplémentaires, valeurs lues en décembre 2026 : réduction salariale plafonnée à
11,31 % (`urssaf.fr`, réduction de cotisations salariales) ; déduction patronale de 1,50 € ou
0,50 € par heure, la borne de 250 salariés ayant disparu au 1er janvier 2026 (`urssaf.fr`,
déduction forfaitaire patronale ; BOSS, § 520) ; plafond d'exonération d'impôt de 7 500 € nets,
soit 8 037 € bruts (`service-public.gouv.fr`, F2617 ; `impots.gouv.fr`, cahier des charges des
déclarations de salaires).

Également applicable au 1er janvier 2027 : le code APE doit être celui de la nomenclature
NAF 2025 (`service-public`, A19192) ; c'est une valeur saisie par la structure.
