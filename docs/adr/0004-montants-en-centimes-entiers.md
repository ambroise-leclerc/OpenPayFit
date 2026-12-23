---
numero: 0004
titre: Montants en centimes entiers
statut: accepté
date: 2026-12-23
---

# ADR-0004 — Montants en centimes entiers

## Contexte

Les salaires et cotisations étaient stockés et calculés en nombres flottants (`Float`). Les
erreurs de représentation binaire (0,1 + 0,2 ≠ 0,3) finissent par produire des écarts d'un
centime entre un total et la somme de ses lignes, inacceptables sur un bulletin.

## Décision

Aucun flottant ne représente de l'argent, ni en mémoire, ni en base, ni dans l'API.

- **Montant** : nombre entier de centimes (`182303` pour 1 823,03 €).
- **Taux** : nombre entier de millièmes de pour cent (`6900` pour 6,90 %, `16` pour 0,016 %).
- **Durée** : nombre entier de centièmes d'heure (`15167` pour 151,67 h).

Une cotisation vaut `arrondir(assiette × taux / 100 000)`, arrondie au centime le plus proche,
la demie s'éloignant de zéro. Chaque ligne est arrondie ; les totaux sont des sommes de lignes
arrondies. Les conversions depuis et vers le texte saisi ou affiché se font aux frontières
(`format.ts` côté interface, `montants.ts` côté moteur).

## Conséquences

- Un total est toujours égal à la somme des lignes affichées.
- Les types `Centimes`, `Taux` et `CentiHeures` sont des alias de `number` : le compilateur ne
  distingue pas un montant d'un taux. À durcir par des types marqués si des confusions
  apparaissent.
- Les seuls flottants du moteur sont les coefficients sans dimension de la réduction générale,
  arrondis à quatre décimales comme le prévoit la règle.

## Options écartées

- **Bibliothèque décimale** (decimal.js, big.js) : exacte mais plus lourde à lire, et inutile
  quand les règles d'arrondi sont au centime.
- **`bigint`** : aucun montant de paie n'approche 2^53 centimes ; `number` se sérialise en JSON
  sans conversion.
