# OpenPayFit

[![Vérifications](https://github.com/ambroise-leclerc/OpenPayFit/actions/workflows/ci.yml/badge.svg)](https://github.com/ambroise-leclerc/OpenPayFit/actions)
[![Licence MIT](https://img.shields.io/badge/licence-MIT-yellow.svg)](LICENSE)

**La paie simple et souveraine des associations et des petites structures.**

OpenPayFit est un logiciel libre qui édite les bulletins de paie de vos salariés : vous décrivez
votre structure une fois, vous vérifiez chaque mois les éléments variables, vous validez. Les
bulletins suivent le modèle réglementaire ; les taux légaux sont tenus à jour dans le logiciel,
jamais à saisir. Vos données restent chez vous : un seul processus, un seul fichier de base.

## Où en est le projet

Version 0.2 : refonte complète, recentrée sur la paie mensuelle
([ADR-0007](docs/adr/0007-perimetre-recentre-sur-la-paie.md)).

| Fait                                                                       | À venir                                                 |
| -------------------------------------------------------------------------- | ------------------------------------------------------- |
| Compte, structure, fiches des salariés, mot de passe oublié                | Déclaration sociale nominative (DSN)                    |
| Calcul de la paie du régime général, barème 2026                           | Barème 2027 définitif (taux Urssaf, réduction générale) |
| Barème 2027 provisoire : plafond, net social nouvelle définition           | Nouvelle grille du taux neutre 2027                     |
| Régularisation progressive des plafonds et de la réduction générale        | Réduction générale sur le minimum de branche            |
| Heures supplémentaires et complémentaires, avec leurs exonérations         | Maintien de salaire et indemnités journalières          |
| Congés payés : compteurs, maladie, fractionnement, solde de fin de contrat | Caisses de congés, congés conventionnels                |
| Prélèvement à la source (taux transmis ou taux neutre)                     | Taxe sur les salaires                                   |
| Bulletin PDF au modèle réglementaire, figé à la validation                 | Remise électronique des bulletins aux salariés          |
| Virements SEPA, écritures comptables, récapitulatif par courriel           | Plan de comptes paramétrable                            |

La feuille de route est la liste des règles « prévues » des
[spécifications](docs/specs/README.md) ; le sort des chantiers annoncés par la version 0.1 est
tranché dans l'[ADR-0011](docs/adr/0011-suites-donnees-a-la-feuille-de-route-de-la-version-0-1.md).

> **Avertissement.** Le calcul reproduit les exemples chiffrés publiés par l'administration,
> mais aucun bulletin n'a encore été comparé à celui d'un logiciel du marché ni relu par un
> professionnel de la paie, et OpenPayFit ne produit pas la DSN. Le barème 2027 est provisoire :
> plusieurs paramètres n'étaient pas publiés le 23 décembre 2026. Le périmètre exact — et tout ce
> qui n'est **pas** couvert — figure dans
> [SPEC-0002](docs/specs/0002-calcul-de-la-paie.md). N'utilisez pas cette version pour une paie
> réelle sans contrôle.

## Démarrer

Prérequis : Node.js 22 ou plus récent.

```bash
git clone https://github.com/ambroise-leclerc/OpenPayFit.git
cd OpenPayFit
npm install
npm run dev          # interface sur http://localhost:5173, API sur le port 3000
```

Aucune configuration n'est nécessaire : la base SQLite est créée dans `apps/api/donnees` au premier
lancement.

### En production

```bash
npm run build
NODE_ENV=production DOSSIER_DONNEES=/var/lib/openpayfit npm start
```

Un seul processus sert l'API et l'interface sur le port `PORT` (3000 par défaut). Placez-le
derrière un serveur mandataire qui assure le HTTPS. Sauvegarder, c'est copier
`DOSSIER_DONNEES` ; ce dossier contient des données personnelles : chiffrez le volume.

Pour que l'application envoie ses courriels (mot de passe oublié, récapitulatif de paie),
indiquez un serveur SMTP et l'adresse publique du site ; sans cela, les messages sont
seulement écrits dans le journal du serveur
([ADR-0010](docs/adr/0010-courriels-par-smtp-facultatifs.md)) :

```bash
SMTP_URL=smtp://identifiant:secret@smtp.exemple.org:587
EXPEDITEUR="OpenPayFit <paie@exemple.org>"
URL_PUBLIQUE=https://paie.exemple.org
```

## Organisation du dépôt

```
packages/paie   Moteur de paie pur : barèmes datés, calcul, modèle de bulletin
apps/api        API Express, base SQLite (Kysely), rendu PDF
apps/web        Interface React
docs/adr        Décisions d'architecture
docs/specs      Spécifications, dont chaque règle est reliée à un test
outils          Scripts de développement et de contrôle de la documentation
```

| Commande                      | Effet                                                                  |
| ----------------------------- | ---------------------------------------------------------------------- |
| `npm run dev`                 | Lance l'API et l'interface avec rechargement                           |
| `npm run verif`               | Tout ce que vérifie la CI : lint, format, types, tests, documentation  |
| `npm test`                    | Tests seuls (`npm run test:watch` pour le mode continu)                |
| `npm run docs:check`          | Contrôle des ADR, des spécifications et de la traçabilité règle ↔ test |
| `npm run adr:new -- "Titre"`  | Nouvelle décision d'architecture                                       |
| `npm run spec:new -- "Titre"` | Nouvelle spécification                                                 |

## Documentation

- [Décisions d'architecture](docs/adr/README.md) — pourquoi le projet est construit ainsi.
- [Spécifications](docs/specs/README.md) — ce que fait le logiciel, règle par règle.
- [Guide de contribution](CONTRIBUTING.md).

## Licence

[MIT](LICENSE).
