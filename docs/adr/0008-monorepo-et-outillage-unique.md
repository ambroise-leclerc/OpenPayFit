---
numero: 0008
titre: Un monorepo et un outillage unique
statut: accepté
date: 2026-12-23
---

# ADR-0008 — Un monorepo et un outillage unique

## Contexte

`backend/` et `frontend/` étaient deux projets indépendants : deux verrous de dépendances, Jest
d'un côté et Vitest de l'autre, CommonJS et ES modules, un `lint` backend qui se contentait
d'afficher « passed », des tests exécutés en série sur un fichier de base partagé.

## Décision

Un dépôt en **espaces de travail npm**, trois paquets :

| Paquet          | Rôle                             | Dépend de              |
| --------------- | -------------------------------- | ---------------------- |
| `packages/paie` | Moteur de paie pur               | rien                   |
| `apps/api`      | API HTTP, persistance, rendu PDF | `paie`                 |
| `apps/web`      | Interface React                  | `paie`, types de `api` |

Un seul outillage, configuré à la racine : TypeScript strict (ES modules partout), ESLint,
Prettier, Vitest. Les sources TypeScript sont consommées directement entre paquets ; `tsx`
exécute l'API en développement, esbuild la compile en un fichier pour la production, Vite
compile l'interface. `npm run verif` enchaîne lint, format, types, tests et contrôle de la
documentation : c'est exactement ce que lance la CI.

## Conséquences

- Une commande pour tout vérifier, la même en local et en CI.
- Le sens des dépendances est contraint : `paie` ne peut rien importer des applications.
- Node 22 au minimum (Node 18 n'est plus maintenu).
- Pas d'étape de compilation entre paquets, donc pas de publication séparée du moteur sur npm
  sans ajouter une vraie construction. À décider si le moteur doit être réutilisé ailleurs.

## Options écartées

- **Deux dépôts ou deux projets** (situation précédente) : contrat d'API dupliqué, outillage
  divergent.
- **Turborepo, Nx, pnpm** : utiles à plus grande échelle ; trois paquets ne justifient pas un
  orchestrateur.
