import path from 'node:path';
import { creerApp } from './app';
import { ouvrirBase } from './bd/base';
import { lireConfig } from './config';

const config = lireConfig();
const bd = ouvrirBase(path.join(config.dossierDonnees, 'openpayfit.sqlite'));
const app = creerApp({
  bd,
  production: config.production,
  dossierInterface: config.dossierInterface,
});

app.listen(config.port, () => {
  console.info(`OpenPayFit écoute sur http://localhost:${config.port}`);
});
