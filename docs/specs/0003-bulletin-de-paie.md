---
numero: 0003
titre: Bulletin de paie
statut: en vigueur
date: 2026-12-23
---

# SPEC-0003 — Bulletin de paie

## Objet

Remettre au salarié un document qui a la forme et les mentions d'un bulletin de paie
réglementaire, lisible, et rééditable à l'identique.

## Périmètre

Le bulletin suit le modèle **pérenne** de l'article 1er de l'arrêté du 25 février 2016 modifié
par l'arrêté du 31 janvier 2023 : valable en 2026, seul admis à compter du 1er janvier 2027 en
l'état des textes publiés (le BOSS indique une coexistence des deux modèles « jusqu'au
31 décembre 2026 » ; service-public évoquait le 18 décembre 2026 une généralisation qui « se
fait toujours attendre », sans texte de report trouvé). Format A4, une page par bulletin, en noir et blanc, PDF produit par le
serveur.

Non couvert : remise dématérialisée avec coffre-fort numérique et droit d'opposition (C. trav.
L. 3243-2), signature ou horodatage, lignes de congés payés et d'activité partielle (R. 3243-1,
12° et 16°), cotisations facultatives, « CSG/CRDS sur les revenus non imposables ». Si la
structure n'applique aucune convention collective, la référence au code du travail pour les
congés et préavis (R. 3243-1, 3°) doit être saisie à la main dans le champ correspondant.

## Règles

| Identifiant | Règle                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Source                                                     | État        |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | ----------- |
| BUL-RUB-001 | Les cotisations obligatoires suivent l'ordre et les libellés du modèle : Santé (maladie ; complémentaire frais de santé), Accidents du travail & maladies professionnelles, Retraite (vieillesse plafonnée, déplafonnée ; retraite complémentaire, CEG et CET par tranche), Famille, Assurance chômage, Apec, Autres charges dues par l'employeur (une seule ligne, sans base ni taux), Cotisations prévues par la convention collective, CSG déductible, CSG/CRDS non déductible (agrégées). | Arrêté du 25/02/2016, art. 1er ; C. trav. R. 3243-2        | implémentée |
| BUL-PDF-001 | Le bulletin existe sous trois formes : aperçu d'un brouillon (filigrané « PROJET »), bulletin validé, lot de tous les bulletins d'un mois. Tous sont servis sans mise en cache.                                                                                                                                                                                                                                                                                                               | —                                                          | implémentée |
| BUL-PDF-002 | Un bulletin validé se réédite à l'identique, à l'octet près.                                                                                                                                                                                                                                                                                                                                                                                                                                  | ADR-0006                                                   | implémentée |
| BUL-PDF-003 | Un bulletin n'est accessible qu'au compte de la structure qui l'a émis.                                                                                                                                                                                                                                                                                                                                                                                                                       | RGPD, art. 32                                              | implémentée |
| BUL-MEN-001 | Les blocs se suivent dans l'ordre du modèle : montant brut ; cotisations obligatoires ; total ; exonérations et allègements ; montant net social ; remboursements ; net à payer avant impôt ; impôt sur le revenu (net imposable, heures exonérées, impôt prélevé, avec cumuls annuels) ; montant net à payer ; total versé par l'employeur. Montant brut et net à payer ressortent visuellement.                                                                                             | Arrêté du 25/02/2016, art. 1er, I et VI                    | implémentée |
| BUL-MEN-002 | Le pied de page incite à conserver le bulletin sans limitation de durée et renvoie à la rubrique consacrée au bulletin de paie sur service-public.fr.                                                                                                                                                                                                                                                                                                                                         | C. trav. R. 3243-5 et R. 3243-1, 15°                       | implémentée |
| BUL-MEN-003 | Les heures supplémentaires ou complémentaires figurent en rémunération avec leur nombre et leur taux majoré ; la réduction de cotisations salariales est portée sur la ligne des exonérations, après les cotisations ; le montant net exonéré d'impôt est indiqué pour le mois et l'année.                                                                                                                                                                                                    | BOSS, heures supplémentaires, § 400 ; arrêté du 25/02/2016 | implémentée |

`BUL-MEN-001` et `BUL-MEN-002` sont vérifiées par un test qui relit le texte et la position
des blocs dans le PDF produit (`apps/api/src/domaines/pdf.test.ts`).

## Correspondance avec l'article R. 3243-1 du code du travail

| Mention                                                                   | Emplacement sur le bulletin                                         |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| 1° Nom et adresse de l'employeur                                          | Cartouche « Employeur »                                             |
| 2° Code APE et SIRET                                                      | Cartouche « Employeur »                                             |
| 3° Convention collective                                                  | Cartouche « Employeur »                                             |
| 4° Nom, emploi, classification du salarié                                 | Cartouche « Salarié » et bandeau d'identité                         |
| 5° Période et heures de travail                                           | En-tête ; « Heures rémunérées » ; lignes de rémunération            |
| 6° Accessoires de salaire                                                 | Lignes de rémunération (primes)                                     |
| 7° Rémunération brute                                                     | « Montant brut »                                                    |
| 8° Cotisations, assiettes, taux salariaux ; autres versements et retenues | Tableau des cotisations ; « Remboursements et déductions diverses » |
| 9° Retenue à la source et somme qui aurait été versée                     | Bloc « Impôt sur le revenu » ; « Net à payer avant impôt »          |
| 9° bis Montant net social                                                 | « Montant net social »                                              |
| 10° Somme reçue par le salarié                                            | « Montant net à payer »                                             |
| 11° Date de paiement                                                      | En-tête                                                             |
| 12° Congés et indemnité correspondante                                    | Non couvert                                                         |
| 13° Total des exonérations                                                | « Exonérations et allègements de cotisations »                      |
| 14° Total versé par l'employeur                                           | « Total versé par l'employeur »                                     |
| 15° Renvoi à service-public.fr                                            | Pied de page                                                        |
| 16° Activité partielle                                                    | Non couvert                                                         |
