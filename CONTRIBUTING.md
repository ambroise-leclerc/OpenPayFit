# Contribuer à OpenPayFit

Merci de votre intérêt. OpenPayFit édite des bulletins de paie : une erreur a des conséquences
pour de vraies personnes. Le projet préfère donc peu de fonctionnalités, exactes et vérifiées.

## En pratique

```bash
npm install
npm run dev        # développer
npm run verif      # avant de pousser : lint, format, types, tests, documentation
```

1. Partez de `develop`, sur une branche nommée en anglais : `feature/…`, `fix/…`, `docs/…`.
2. Ouvrez la demande de fusion vers `develop`. La CI exécute `npm run verif` et la compilation.
3. Messages de commit en français, au format Conventional Commits :
   `feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`.
   Exemple : `feat: calcule l'indemnité de congés payés`.

## Une règle, un identifiant, un test

Tout comportement observable et tout calcul est décrit par une **règle** dans une spécification
de `docs/specs/`, avec un identifiant stable (`PAIE-RGD-001`) et un état.

- Vous ajoutez un comportement : ajoutez la règle (état `prévue`), écrivez un test dont
  l'intitulé commence par l'identifiant, implémentez, passez la règle à `implémentée`.
- Vous modifiez un comportement : modifiez la règle et son test dans le même commit.
- Une règle de calcul cite sa **source officielle** (Urssaf, BOSS, Légifrance, BOFiP) et, quand
  il en existe, reproduit un exemple chiffré publié.

`npm run docs:check` refuse une règle implémentée sans test, un test qui cite une règle
inconnue, et une règle encore « prévue » alors qu'elle est testée.

## Une décision d'architecture, un ADR

Changer une dépendance structurante, le modèle de données, une frontière entre paquets ou le
périmètre demande une décision écrite : `npm run adr:new -- "Titre"`, puis remplissez Contexte,
Décision, Conséquences et Options écartées. Une décision acceptée ne se réécrit pas : une
nouvelle la remplace. Le fonctionnement complet est décrit dans
[ADR-0001](docs/adr/0001-registre-de-decisions-et-specifications.md).

## Conventions de code

- **Langue** : tout est en français — identifiants métier sans accents, commentaires et
  messages avec ([ADR-0009](docs/adr/0009-vocabulaire-metier-en-francais.md)).
- **Argent** : jamais de flottant ; centimes entiers
  ([ADR-0004](docs/adr/0004-montants-en-centimes-entiers.md)).
- **Moteur de paie** : fonctions pures, sans entrée-sortie ni horloge ; un paramètre légal vit
  dans un barème daté ([ADR-0003](docs/adr/0003-moteur-de-paie-pur-et-baremes-dates.md)).
- **Base de données** : une modification de schéma est une nouvelle migration ; on ne modifie
  jamais une migration publiée ([ADR-0002](docs/adr/0002-sqlite-et-kysely.md)).
- **API** : entrées validées par un schéma de `contrats.ts` ; chaque requête filtrée par la
  structure du compte ; messages d'erreur lisibles par un non-spécialiste.
- **Interface** : composants fonctionnels, CSS Modules, jetons de `base.css` ; respect des
  principes de [SPEC-0005](docs/specs/0005-interface.md), accessibilité comprise.
- **Style** : ESLint sans avertissement, Prettier ; nommage `camelCase`, `PascalCase` pour les
  types et composants, `MAJUSCULES` pour les constantes.
- **Sécurité** : aucun secret dans le dépôt ; aucune donnée personnelle réelle dans les tests,
  les captures ou les tickets.

## Signaler un problème

Ouvrez un ticket avec le gabarit adapté. Pour un écart de calcul, indiquez la période, les
éléments saisis, le montant obtenu, le montant attendu et la source qui le justifie — sans
donnée nominative. Pour une faille de sécurité, écrivez au mainteneur plutôt que d'ouvrir un
ticket public.
