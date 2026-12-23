import path from 'node:path';

export interface Config {
  port: number;
  production: boolean;
  dossierDonnees: string;
  /** Dossier de l'interface compilée, servie par l'API en production (ADR-0005). */
  dossierInterface: string;
  /** Adresse du serveur d'envoi, « smtp://identifiant:secret@hote:587 » ; null : aucun envoi. */
  smtp: string | null;
  expediteur: string;
  /** Adresse publique de l'application, pour les liens des courriels. */
  urlPublique: string;
}

export function lireConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return {
    port: Number(env.PORT ?? 3000),
    production: env.NODE_ENV === 'production',
    dossierDonnees: path.resolve(env.DOSSIER_DONNEES ?? './donnees'),
    dossierInterface: path.resolve(env.DOSSIER_INTERFACE ?? '../web/dist'),
    smtp: env.SMTP_URL || null,
    expediteur: env.EXPEDITEUR ?? 'OpenPayFit <ne-pas-repondre@localhost>',
    urlPublique: (env.URL_PUBLIQUE ?? 'http://localhost:5173').replace(/\/$/, ''),
  };
}
