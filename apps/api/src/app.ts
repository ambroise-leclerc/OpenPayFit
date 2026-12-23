import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { Express } from 'express';
import helmet from 'helmet';
import type { Base } from './bd/base';
import { routesComptes } from './domaines/comptes';
import { routesPaies } from './domaines/paies';
import { routesSalaries } from './domaines/salaries';
import { ErreurHttp, gererErreurs } from './http/erreurs';
import { exigerSession } from './http/session';
import { messagerieJournal } from './messagerie';
import type { Messagerie } from './messagerie';

export interface Options {
  bd: Base;
  production?: boolean;
  /** Dossier de l'interface compilée ; servi s'il existe. */
  dossierInterface?: string;
  messagerie?: Messagerie;
  /** Adresse publique, pour les liens envoyés par courriel. */
  urlPublique?: string;
}

export function creerApp({
  bd,
  production = false,
  dossierInterface,
  messagerie = messagerieJournal,
  urlPublique = 'http://localhost:5173',
}: Options): Express {
  const app = express();
  app.disable('x-powered-by');
  if (production) app.set('trust proxy', 1);
  app.use(
    helmet({
      contentSecurityPolicy: { directives: { 'frame-src': ["'self'"], 'object-src': ["'self'"] } },
    }),
  );
  app.use(express.json({ limit: '100kb' }));

  const api = express.Router();
  // Les bulletins contiennent des données personnelles : jamais de mise en cache partagée.
  api.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  api.get('/sante', (_req, res) => {
    res.json({ etat: 'ok' });
  });
  api.use(routesComptes(bd, { production, messagerie, urlPublique }));
  api.use('/salaries', exigerSession(bd), routesSalaries(bd));
  api.use(exigerSession(bd), routesPaies(bd, messagerie));
  api.use(() => {
    throw new ErreurHttp(404, 'Ressource introuvable.');
  });
  app.use('/api', api);

  if (dossierInterface && fs.existsSync(dossierInterface)) {
    app.use(express.static(dossierInterface));
    app.get('/{*chemin}', (_req, res) => {
      res.sendFile(path.join(dossierInterface, 'index.html'));
    });
  }

  app.use(gererErreurs);
  return app;
}
