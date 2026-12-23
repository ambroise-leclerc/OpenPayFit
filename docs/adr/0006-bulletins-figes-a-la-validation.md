---
numero: 0006
titre: Des bulletins figés à la validation
statut: accepté
date: 2026-12-23
---

# ADR-0006 — Des bulletins figés à la validation

## Contexte

Un bulletin remis au salarié est un document : il doit pouvoir être réédité à l'identique des
années plus tard, même si le salarié a déménagé, changé de salaire, ou si les barèmes et le
logiciel ont évolué. La version 0.1 recomposait le PDF à partir des fiches courantes.

## Décision

La paie d'un mois a deux états.

- **Brouillon** : rien n'est stocké hormis les éléments variables saisis. Le résultat est
  recalculé à chaque lecture à partir des fiches, des variables et des cumuls.
- **Validée** : pour chaque salarié, un `DocumentBulletin` autoportant est enregistré en JSON —
  identité de l'employeur et du salarié à cette date, résultat complet du calcul, cumuls,
  identifiant du barème. Le PDF est toujours rendu à partir de ce seul document, avec des
  métadonnées de date fixes : deux rendus sont identiques à l'octet près.

Les paies se valident **dans l'ordre, sans saut de mois**, car les cumuls de chaque bulletin
partent de ceux du précédent. Seule la **dernière** paie validée peut être rouverte ; elle
redevient alors un brouillon.

## Conséquences

- Modifier une fiche n'altère jamais un bulletin passé.
- Les cumuls annuels se lisent dans le dernier bulletin validé, sans recalcul de l'année.
- Le format `DocumentBulletin` devient un engagement : toute évolution doit rester capable de
  lire les anciens documents (champ optionnel ou conversion à la lecture).
- Corriger un mois ancien impose de rouvrir les mois suivants un à un. C'est contraignant, et
  cohérent avec la pratique : une erreur ancienne se régularise sur la paie en cours.
- Le PDF n'est pas archivé comme fichier : sa stabilité dépend du moteur de rendu. Archiver le
  fichier signé sera à décider avec la dématérialisation des bulletins.

## Options écartées

- **Recalculer à la demande** (situation précédente) : le bulletin change quand les données
  changent.
- **Stocker le PDF seul** : fige le document mais perd les données structurées, nécessaires aux
  cumuls et aux futures déclarations.
- **Historiser chaque table** : généralité coûteuse pour un besoin qui se résume à photographier
  un document.
