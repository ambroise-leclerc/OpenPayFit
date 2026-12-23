---
numero: 0003
titre: Un moteur de paie pur, aux barèmes datés
statut: accepté
date: 2026-12-23
---

# ADR-0003 — Un moteur de paie pur, aux barèmes datés

## Contexte

Le calcul de la version 0.1 lisait ses règles en base (un langage de règles en YAML, éditable
depuis une interface d'administration), mêlait accès aux données et arithmétique, et conservait
en parallèle l'ancien calcul forfaitaire. Aucun résultat n'était comparé à un exemple officiel.
Des règles de paie modifiables à l'exécution par n'importe quel utilisateur authentifié sont
aussi un risque : un taux légal n'est pas un réglage.

## Décision

Le calcul vit dans un paquet isolé, **`@openpayfit/paie`**, qui expose une fonction pure :
`calculerPaie(entrée) → résultat`.

- **Aucune entrée-sortie, aucune horloge** : ni base, ni réseau, ni `Date.now()`. La période,
  les paramètres de l'employeur et les cumuls antérieurs sont des entrées. ESLint interdit les
  imports et globales correspondants dans ce paquet.
- **Les paramètres légaux sont du code** : un objet `Bareme` typé par date d'effet
  (`baremes/2026.ts`), choisi par `baremePour(période)`. Chaque valeur renvoie à sa source
  officielle dans SPEC-0002. Changer un taux, c'est une revue de code et un test.
- **Calcul en cumul annuel** : tranches, plafond et réduction générale sont calculés sur les
  cumuls depuis janvier, le mois étant obtenu par différence. La régularisation progressive est
  ainsi le cas général, pas un traitement à part.
- Le résultat contient à la fois les cotisations élémentaires (une par organisme et nature,
  utiles aux déclarations) et leur présentation en rubriques du modèle réglementaire.
- Les tests reproduisent les exemples chiffrés publiés par l'administration.

## Conséquences

- Le moteur se teste en millisecondes, sans base, et s'exécute aussi bien côté serveur que dans
  un navigateur ou un script.
- Un bulletin est reproductible : mêmes entrées, même résultat, quel que soit le jour du calcul.
- Une revalorisation en cours d'année (trois valeurs du Smic en 2026) se traduit par un barème
  supplémentaire de quelques lignes.
- Les spécificités d'un employeur (taux accidents du travail, mutuelle, effectif) restent des
  entrées ; les conventions collectives ne sont pas modélisées et demanderont une décision.
- Une mise à jour légale exige une nouvelle version du logiciel. C'est voulu : elle arrive
  testée.

## Options écartées

- **Règles en base, éditables** (situation précédente) : souple, mais invérifiable et dangereux.
- **Moteur de règles générique ou DSL** : la complexité de la paie est dans les cas
  particuliers, pas dans l'expression des formules ; du TypeScript typé se lit et se teste
  mieux.
- **S'appuyer sur un service de calcul externe** : contraire à l'objectif de souveraineté et
  d'auto-hébergement.
