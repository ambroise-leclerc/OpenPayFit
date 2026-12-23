---
numero: 0005
titre: Une seule origine, des sessions par cookie
statut: accepté
date: 2026-12-23
---

# ADR-0005 — Une seule origine, des sessions par cookie

## Contexte

L'interface et l'API vivaient sur deux origines : CORS ouvert à tous, jeton JWT de 24 heures
conservé dans `localStorage`, donc lisible par tout script injecté, et impossible à révoquer.
Les types de l'API étaient recopiés à la main dans un client de 2 400 lignes. Les données
manipulées — salaires, numéros de sécurité sociale — justifient mieux.

## Décision

- **Une seule origine.** En production, l'API sert l'interface compilée ; en développement,
  Vite relaie `/api` vers l'API. Pas de CORS.
- **Sessions côté serveur.** À la connexion, un jeton aléatoire de 256 bits est remis dans un
  cookie `HttpOnly`, `SameSite=Strict`, `Secure` en production. Seul son condensat SHA-256 est
  conservé en base, avec une expiration à sept jours ; la déconnexion le supprime.
- **Mots de passe** dérivés par scrypt (module `node:crypto`), sel aléatoire par compte.
- **Contrat unique.** `apps/api/src/contrats.ts` définit les schémas de validation (zod) et les
  types de réponses ; l'interface les importe en tant que types. Une divergence est une erreur
  de compilation.
- Chaque requête métier est filtrée par la structure du compte connecté ; l'accès à la ressource
  d'un autre compte répond 404.

## Conséquences

- Le jeton de session est hors de portée du JavaScript de la page, et révocable.
- `SameSite=Strict` et une API exclusivement JSON écartent les requêtes forgées depuis un autre
  site sans jeton anti-CSRF supplémentaire. À revoir si l'API doit un jour être appelée depuis
  une autre origine.
- Un déploiement est un seul processus et un dossier de données.
- Une API publique pour des tiers demandera un autre mécanisme (jetons d'accès) et une décision.
- Un compte possède une seule structure dans cette version (voir SPEC-0001).

## Options écartées

- **JWT en `localStorage`** (situation précédente) : exposé au XSS, non révocable.
- **JWT dans un cookie** : possible, mais sans avantage sur un jeton opaque dès lors qu'une base
  est consultée à chaque requête, et la révocation reste à construire.
- **Fournisseur d'identité externe** : dépendance à un tiers, contraire à l'auto-hébergement
  simple.
- **bcrypt** : module natif supplémentaire ; scrypt est fourni par Node.
