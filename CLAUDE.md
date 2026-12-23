# CLAUDE.md — guide pour les assistants IA

OpenPayFit édite les bulletins de paie des associations et des petites structures françaises.
Une erreur de calcul touche de vraies personnes : le projet préfère peu de fonctionnalités,
exactes, sourcées et testées. Lire d'abord `docs/adr/README.md` (pourquoi) et
`docs/specs/README.md` (quoi).

## Carte du dépôt

```
packages/paie/src     Moteur de paie pur (aucune entrée-sortie, aucune horloge)
  baremes/            Paramètres légaux datés ; un fichier par année
  moteur.ts           calculerPaie(entrée) → résultat
  presentation.ts     Regroupement en rubriques du modèle réglementaire
  bulletin.ts         DocumentBulletin : le bulletin figé, autoportant
apps/api/src          API Express 5
  contrats.ts         Schémas zod des entrées + types des réponses (source unique)
  bd/                 SQLite via Kysely ; migrations SQL dans migrations.ts
  domaines/           comptes, salaries, paies, pdf, virements (SEPA), ecritures (comptabilité)
  messagerie.ts       Envoi de courriels par SMTP, facultatif (ADR-0010)
  http/               sessions par cookie, gestion des erreurs
apps/web/src          Interface React 19 (Vite, react-router, CSS Modules)
  pages/              Connexion, Demarrage, Accueil, Salaries, FicheSalarie, PaieMois…
  ui/                 Composants partagés ; jetons de style dans base.css
docs/adr              Décisions d'architecture (format et cycle de vie : ADR-0001)
docs/specs            Spécifications ; chaque règle a un identifiant relié à un test
outils/               dev.mjs (lancement), docs.mjs (contrôle de la documentation)
```

Sens des dépendances : `paie` ← `api` ← `web` (types seulement). `paie` n'importe rien.

## Commandes

```bash
npm install
npm run dev                    # API (3000) + interface (5173, relaie /api)
npm run verif                  # lint + format + types + tests + docs — à lancer avant de conclure
npm test                       # tous les tests ; npx vitest run --project paie|api|web
npm run format                 # Prettier
npm run docs:check             # ADR, specs, traçabilité règle ↔ test
npm run adr:new -- "Titre"     # nouvelle décision
npm run spec:new -- "Titre"    # nouvelle spécification
npm run build && npm start     # production : un processus sert API et interface
```

Node 22 ou plus. Aucun fichier `.env` requis ; la base est créée dans `apps/api/donnees` (ignoré par
git). Les tests de l'API utilisent une base `:memory:` neuve par test.

## Règles de travail

1. **Une règle, un identifiant, un test.** Tout comportement ou calcul nouveau commence par une
   ligne dans une spécification (`PAIE-XXX-001`, état `prévue`), puis un test dont l'intitulé
   commence par l'identifiant, puis le code, puis l'état `implémentée`. `docs:check` échoue
   sinon.
2. **Un paramètre légal n'est jamais deviné.** Taux, plafond, seuil : relevé sur une source
   officielle (Urssaf, BOSS, Légifrance, BOFiP), cité dans la spécification, placé dans un
   barème daté. En cas de doute, le dire et marquer la règle « à confirmer », pas inventer.
3. **Jamais de flottant pour de l'argent.** Centimes entiers, taux en millièmes de pour cent,
   durées en centièmes d'heure (ADR-0004).
4. **Le moteur reste pur.** Pas d'import Node, pas de `Date.now()`, pas d'accès aux données
   dans `packages/paie` ; ESLint l'interdit.
5. **Un bulletin validé ne change plus.** Faire évoluer `DocumentBulletin` de façon compatible
   avec les documents déjà enregistrés (ADR-0006).
6. **Une migration publiée ne se modifie pas** : en ajouter une à la fin de `MIGRATIONS`.
7. **Cloisonnement.** Chaque requête est filtrée par la structure du compte connecté ; tester
   l'accès croisé (voir `SAL-002`, `BUL-PDF-003`).
8. **Décision structurante = ADR** (dépendance, modèle de données, frontière, périmètre).
   Le périmètre est volontairement étroit (ADR-0007) : ne pas réintroduire DSN, connecteurs,
   congés, etc. sans spécification.
9. **Interface** : suivre les principes de SPEC-0005 — trois destinations, une action
   principale par écran, pas de jargon sans explication, accessibilité.

## Conventions

- **Langue** : français partout. Identifiants métier sans accents (`salarie`, `periode`) ;
  commentaires, libellés, messages et documentation avec une orthographe complète. Vocabulaire :
  salarié, structure, bulletin, paie, cotisation (ADR-0009).
- **Nommage** : `camelCase` (variables, fonctions), `PascalCase` (types, composants),
  `MAJUSCULES` (constantes), `snake_case` (colonnes SQL).
- **Commits** : Conventional Commits en français (`feat:`, `fix:`, `docs:`, `refactor:`,
  `test:`, `chore:`). Branches en anglais depuis `develop` (`feature/…`, `fix/…`) ; les demandes
  de fusion ciblent `develop`.
- **Commentaires** : expliquer le pourquoi ou la règle appliquée, jamais paraphraser le code.
- **Sécurité** : aucun secret ni donnée personnelle réelle dans le dépôt, les tests ou les
  tickets ; numéros de sécurité sociale et SIRET d'exemple fictifs mais à clé valide.

## Recettes

**Nouveau barème** (revalorisation, nouvelle année) : ajouter un objet dans
`packages/paie/src/baremes/AAAA.ts` en partant du précédent (`{ ...BAREME, id, debut, … }`),
l'inscrire dans `BAREMES`, compléter l'annexe de SPEC-0002 avec les sources, ajouter un test
`PAIE-BAR-…`.

**Nouvelle cotisation** : ajouter le taux au type `Bareme` et aux barèmes, la ligne dans
`calculerCotisations` avec sa rubrique, vérifier le regroupement dans `presentation.ts`, écrire
le test avec un montant calculé à la main.

**Nouvelle route** : schéma dans `contrats.ts`, route dans `domaines/`, test dans
`api.test.ts` (cas nominal, saisie invalide, accès d'un autre compte), fonction dans
`apps/web/src/api.ts`.

**Nouvel écran** : page dans `apps/web/src/pages/`, route dans `Application.tsx`, composants de
`ui/ui.tsx`, test dans `Application.test.tsx` avec l'API simulée.

**Vérifier un bulletin à l'œil** : générer l'aperçu (`/api/paies/AAAA-MM/salaries/ID/apercu.pdf`)
et le convertir en image (`pdftoppm -png`).
