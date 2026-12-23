import path from 'node:path';

export interface Config {
  port: number;
  production: boolean;
  dossierDonnees: string;
  /** Dossier de l'interface compilée, servie par l'API en production (ADR-0005). */
  dossierInterface: string;
}

export function lireConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return {
    port: Number(env.PORT ?? 3000),
    production: env.NODE_ENV === 'production',
    dossierDonnees: path.resolve(env.DOSSIER_DONNEES ?? './donnees'),
    dossierInterface: path.resolve(env.DOSSIER_INTERFACE ?? '../web/dist'),
  };
}
