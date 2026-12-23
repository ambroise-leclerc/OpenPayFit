---
numero: 0005
titre: Interface
statut: en vigueur
date: 2026-12-23
---

# SPEC-0005 — Interface

## Objet

Une personne qui n'a jamais fait de paie doit pouvoir éditer son premier bulletin sans
formation, et les suivants en quelques minutes par mois.

## Périmètre

Application web monopage, utilisable au clavier, sur ordinateur comme sur téléphone. Non
couvert : mode hors ligne, application mobile, espace salarié, thème sombre.

## Principes

Ces principes guident les revues ; ils ne se testent pas tous automatiquement.

1. **Trois destinations** : Accueil, Salariés, Structure. La paie du mois s'ouvre depuis
   l'accueil ; aucune autre entrée de menu.
2. **Une action principale par écran**, toujours la suivante dans le parcours.
3. **Pas de jargon sans explication** : chaque champ inhabituel indique où trouver la valeur
   (« notifié par votre Carsat », « sur votre avis Sirene »).
4. **Le logiciel sait, l'utilisateur ne saisit pas** : aucun taux légal à renseigner ; seules
   les valeurs propres à la structure sont demandées.
5. **Rien d'irréversible par surprise** : le brouillon se modifie librement ; la validation est
   un geste explicite, et la dernière paie peut être rouverte.
6. **Les anomalies se voient avant la validation** : salaire sous le Smic, taux d'impôt absent.
7. **Accessibilité** : libellés associés aux champs, erreurs annoncées, navigation au clavier,
   contrastes conformes au niveau AA, respect de la préférence de réduction des animations.
8. **Sobriété** : polices du système, aucune ressource tierce, aucun traceur.

## Règles

| Identifiant | Règle                                                                                                                                                                                    | Source                  | État        |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- | ----------- |
| IHM-FMT-001 | Les montants se saisissent à la française (« 1 850,50 ») et sont convertis en centimes sans passer par un flottant approximatif ; une saisie non numérique est refusée, pas interprétée. | ADR-0004                | implémentée |
| IHM-CNX-001 | Les erreurs renvoyées par l'API s'affichent sous le champ concerné et sont annoncées aux lecteurs d'écran.                                                                               | Principe 7              | implémentée |
| IHM-ACC-001 | Tant qu'aucun salarié n'existe, l'accueil propose une seule action : en ajouter un. Ensuite, il propose la paie du mois à traiter.                                                       | Principes 2             | implémentée |
| IHM-PAI-001 | L'écran de paie affiche, par salarié, le brut et le net à payer, les avertissements du calcul, et en tête les totaux du mois.                                                            | Principe 6              | implémentée |
| IHM-PAI-002 | « Ajuster » ouvre la saisie des éléments du mois ; « Recalculer » met à jour la ligne et les totaux sans recharger la page.                                                              | SPEC-0004               | implémentée |
| IHM-PAI-003 | Après validation, l'écran donne accès à chaque bulletin et au lot du mois, et ne propose plus de modifier.                                                                               | SPEC-0004               | implémentée |
| IHM-PAI-004 | Après validation, l'écran propose le fichier de virements et les écritures comptables ; un refus (IBAN manquant) s'explique dans la page, sans quitter l'écran.                          | Principes 2             | implémentée |
| IHM-PAI-005 | « Ajuster » propose les heures supplémentaires à 25 % et à 50 % pour un temps plein, les heures complémentaires à 10 % et à 25 % pour un temps partiel.                                  | SPEC-0002, PAIE-HSU-001 | implémentée |
| IHM-CNX-002 | Depuis la connexion, « Mot de passe oublié ? » permet de demander un lien ; le lien reçu ouvre le choix du nouveau mot de passe.                                                         | SPEC-0001, CPT-004      | implémentée |
| IHM-DEM-001 | Un compte sans structure n'accède qu'au démarrage guidé.                                                                                                                                 | Principe 2              | implémentée |
