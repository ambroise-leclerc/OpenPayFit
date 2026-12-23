---
numero: 0010
titre: Courriels par SMTP, facultatifs
statut: accepté
date: 2026-12-23
---

# ADR-0010 — Courriels par SMTP, facultatifs

## Contexte

Deux besoins supposent d'écrire à la personne qui tient la paie : retrouver l'accès à son
compte quand le mot de passe est oublié (`CPT-004`), et garder une trace de chaque validation
(`PAIE-NOT-001`). OpenPayFit s'installe souvent chez une association, sur une petite machine,
sans service d'envoi dédié ; l'installation doit rester possible sans rien configurer.

## Décision

L'application envoie ses courriels **par un serveur SMTP indiqué par l'exploitant**, à travers
une interface `Messagerie` à une seule méthode ; sans configuration, **rien n'est envoyé** et le
message est écrit dans le journal du serveur.

- Variables : `SMTP_URL` (`smtp://identifiant:secret@hote:587`), `EXPEDITEUR`, `URL_PUBLIQUE`
  (base des liens). Bibliothèque : `nodemailer`, seule dépendance ajoutée.
- Les courriels sont en texte brut, sans image ni lien de suivi.
- Aucun bulletin ni aucune donnée nominative de salarié ne part par courriel : le courriel
  n'est pas chiffré de bout en bout, et la remise électronique du bulletin suppose des garanties
  (C. trav. L. 3243-2) que ce canal n'offre pas.
- Un envoi en échec est journalisé et ne fait jamais échouer l'action qui l'a déclenché.
- Le lien de réinitialisation est à usage unique, valable une heure ; seul son condensat est
  conservé, comme pour les sessions (ADR-0005).

## Conséquences

- Sans SMTP, un mot de passe oublié se récupère en lisant le lien dans le journal du serveur :
  acceptable pour une installation personnelle, à documenter pour un hébergeur.
- Les tests injectent une messagerie en mémoire et vérifient le contenu des messages.
- À réexaminer si l'on veut remettre les bulletins aux salariés par voie électronique : il
  faudra un espace salarié authentifié, pas un courriel.

## Options écartées

- **Service d'envoi par API (fournisseur tiers)** : dépendance à un prestataire et transfert de
  données hors de l'hébergement choisi par l'association.
- **Question secrète ou réinitialisation par l'administrateur seul** : moins sûr dans le premier
  cas, bloquant pour un compte unique dans le second.
- **Envoi des bulletins en pièce jointe** : écarté pour la confidentialité, voir ci-dessus.
