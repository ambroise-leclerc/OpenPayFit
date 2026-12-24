---
numero: 0001
titre: Comptes, structure et salariés
statut: en vigueur
date: 2026-12-23
---

# SPEC-0001 — Comptes, structure et salariés

## Objet

Une personne — souvent la trésorière ou le trésorier bénévole d'une association — crée un
compte, décrit sa structure une fois, puis tient à jour les fiches de ses salariés. Ces
informations alimentent les mentions obligatoires du bulletin (SPEC-0003).

## Périmètre

Couvert : inscription, connexion, structure unique par compte, fiches des salariés.

Non couvert dans cette version : plusieurs structures par compte, plusieurs utilisateurs par
structure et délégation de droits, double
authentification, espace salarié, export et effacement des données (droits RGPD à outiller).

## Règles

| Identifiant | Règle                                                                                                                                                                                                                                                      | Source                      | État        |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- | ----------- |
| CPT-001     | L'inscription ouvre une session portée par un cookie `HttpOnly` et `SameSite=Strict` ; aucune réponse ne contient le mot de passe ni son empreinte.                                                                                                        | ADR-0005                    | implémentée |
| CPT-002     | Un mot de passe compte au moins 10 caractères ; une adresse e-mail ne sert qu'à un compte, sans tenir compte de la casse.                                                                                                                                  | ADR-0005                    | implémentée |
| CPT-003     | Toute route métier exige une session valide (401 sinon) ; la déconnexion révoque la session.                                                                                                                                                               | ADR-0005                    | implémentée |
| CPT-004     | Un mot de passe oublié se réinitialise par un lien à usage unique, valable une heure, envoyé par e-mail ; le changement ferme les sessions ouvertes.                                                                                                       | ADR-0010                    | implémentée |
| CPT-005     | La demande de réinitialisation répond de la même façon que l'adresse corresponde ou non à un compte ; une nouvelle demande annule le lien précédent.                                                                                                       | ADR-0010                    | implémentée |
| STR-001     | La structure porte les mentions de l'employeur : nom, adresse, SIRET (14 chiffres, clé de Luhn vérifiée), code APE, convention collective. SIRET et code APE sont normalisés à l'enregistrement. Sans structure, les routes métier répondent 409.          | C. trav. R. 3243-1, 1° à 3° | implémentée |
| STR-002     | Une saisie invalide est refusée avec un message par champ fautif, en français.                                                                                                                                                                             | —                           | implémentée |
| STR-003     | La structure précise ce qui fait varier les cotisations : tranche d'effectif, taux accidents du travail, assujettissement à la taxe d'apprentissage, taux de versement mobilité, parts de la mutuelle collective.                                          | SPEC-0002                   | implémentée |
| STR-004     | Entre 11 et 49 salariés, la structure indique si elle en compte moins de 20 ; à défaut de réponse, le logiciel retient 20 ou plus, cas le moins favorable à l'employeur.                                                                                   | SPEC-0002, PAIE-HSU-004     | implémentée |
| STR-005     | La structure choisit le décompte des congés (jours ouvrables ou ouvrés), le mois d'ouverture de la période de référence et l'attribution des jours de fractionnement ; à défaut, les règles du code du travail s'appliquent.                               | SPEC-0006                   | implémentée |
| SAL-001     | La fiche d'un salarié porte les mentions du bulletin : identité, emploi, classification, statut, contrat, date d'entrée. Le numéro de sécurité sociale est contrôlé par sa clé (97 − n mod 97, Corse comprise). Le matricule est unique dans la structure. | C. trav. R. 3243-1, 4°      | implémentée |
| SAL-002     | Un compte ne voit ni ne modifie jamais les salariés d'une autre structure ; l'accès répond 404.                                                                                                                                                            | RGPD, art. 32               | implémentée |
| SAL-003     | Un salarié qui a déjà un bulletin ne se supprime pas : on renseigne sa date de sortie.                                                                                                                                                                     | ADR-0006                    | implémentée |
