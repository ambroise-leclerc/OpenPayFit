import path from 'node:path';
import { creerApp } from './app';
import { ouvrirBase } from './bd/base';
import { lireConfig } from './config';
import { messagerieJournal, messagerieSmtp } from './messagerie';

const config = lireConfig();
const bd = ouvrirBase(path.join(config.dossierDonnees, 'openpayfit.sqlite'));
const app = creerApp({
  bd,
  production: config.production,
  dossierInterface: config.dossierInterface,
  messagerie: config.smtp ? messagerieSmtp(config.smtp, config.expediteur) : messagerieJournal,
  urlPublique: config.urlPublique,
});

app.listen(config.port, () => {
  console.info(`OpenPayFit écoute sur http://localhost:${config.port}`);
});
