import crypto from 'node:crypto';
import { Router } from 'express';
import type { Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import type { Base, TableStructure } from '../bd/base';
import * as contrats from '../contrats';
import type { Moi, Structure } from '../contrats';
import { ErreurHttp } from '../http/erreurs';
import {
  exigerSession,
  fermerSession,
  hacherMotDePasse,
  ouvrirSession,
  verifierMotDePasse,
} from '../http/session';

export const utilisateurDe = (res: Response): string => res.locals.utilisateurId as string;

export function versStructure(ligne: TableStructure): Structure & { id: string } {
  return {
    id: ligne.id,
    raisonSociale: ligne.raisonSociale,
    forme: ligne.forme,
    siret: ligne.siret,
    codeNaf: ligne.codeNaf,
    adresse: ligne.adresse,
    codePostal: ligne.codePostal,
    ville: ligne.ville,
    conventionCollective: ligne.conventionCollective,
    effectif: ligne.effectif,
    tauxAtmp: ligne.tauxAtmp,
    assujettiTaxeApprentissage: ligne.assujettiTaxeApprentissage === 1,
    tauxVersementMobilite: ligne.tauxVersementMobilite,
    complementaireSante:
      ligne.santePartSalariale === null || ligne.santePartPatronale === null
        ? null
        : { partSalariale: ligne.santePartSalariale, partPatronale: ligne.santePartPatronale },
  };
}

/** Structure de l'utilisateur connecté ; la plupart des écrans en ont besoin. */
export async function structureDe(bd: Base, utilisateurId: string): Promise<TableStructure> {
  const ligne = await bd
    .selectFrom('structure')
    .selectAll()
    .where('utilisateurId', '=', utilisateurId)
    .executeTakeFirst();
  if (!ligne) throw new ErreurHttp(409, 'Renseignez d’abord votre structure.');
  return ligne;
}

async function moi(bd: Base, utilisateurId: string): Promise<Moi> {
  const utilisateur = await bd
    .selectFrom('utilisateur')
    .select(['id', 'nom', 'email'])
    .where('id', '=', utilisateurId)
    .executeTakeFirstOrThrow();
  const ligne = await bd
    .selectFrom('structure')
    .selectAll()
    .where('utilisateurId', '=', utilisateurId)
    .executeTakeFirst();
  return { utilisateur, structure: ligne ? versStructure(ligne) : null };
}

export function routesComptes(bd: Base, options: { production: boolean }): Router {
  const routes = Router();
  // Freine les essais de mots de passe en rafale.
  const frein = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: options.production ? 20 : 10_000,
    message: { erreur: 'Trop de tentatives. Réessayez dans quelques minutes.' },
  });

  routes.post('/inscription', frein, async (req, res) => {
    const donnees = contrats.inscription.parse(req.body);
    const existant = await bd
      .selectFrom('utilisateur')
      .select('id')
      .where('email', '=', donnees.email)
      .executeTakeFirst();
    if (existant) {
      throw new ErreurHttp(409, 'Un compte existe déjà avec cette adresse.', {
        email: 'Adresse déjà utilisée.',
      });
    }
    const id = crypto.randomUUID();
    await bd
      .insertInto('utilisateur')
      .values({
        id,
        nom: donnees.nom,
        email: donnees.email.toLowerCase(),
        motDePasse: await hacherMotDePasse(donnees.motDePasse),
        creeLe: new Date().toISOString(),
      })
      .execute();
    await ouvrirSession(bd, res, id, options.production);
    res.status(201).json(await moi(bd, id));
  });

  routes.post('/connexion', frein, async (req, res) => {
    const donnees = contrats.connexion.parse(req.body);
    const utilisateur = await bd
      .selectFrom('utilisateur')
      .select(['id', 'motDePasse'])
      .where('email', '=', donnees.email.trim())
      .executeTakeFirst();
    if (!utilisateur || !(await verifierMotDePasse(donnees.motDePasse, utilisateur.motDePasse))) {
      throw new ErreurHttp(401, 'Adresse e-mail ou mot de passe incorrect.');
    }
    await ouvrirSession(bd, res, utilisateur.id, options.production);
    res.json(await moi(bd, utilisateur.id));
  });

  routes.post('/deconnexion', async (req, res) => {
    await fermerSession(bd, req, res);
    res.status(204).end();
  });

  routes.get('/moi', exigerSession(bd), async (_req, res) => {
    res.json(await moi(bd, utilisateurDe(res)));
  });

  routes.put('/structure', exigerSession(bd), async (req, res) => {
    const donnees = contrats.structure.parse(req.body);
    const utilisateurId = utilisateurDe(res);
    const { complementaireSante, assujettiTaxeApprentissage, ...reste } = donnees;
    const valeurs = {
      ...reste,
      assujettiTaxeApprentissage: assujettiTaxeApprentissage ? 1 : 0,
      santePartSalariale: complementaireSante?.partSalariale ?? null,
      santePartPatronale: complementaireSante?.partPatronale ?? null,
    };
    await bd
      .insertInto('structure')
      .values({
        id: crypto.randomUUID(),
        utilisateurId,
        creeLe: new Date().toISOString(),
        ...valeurs,
      })
      .onConflict((conflit) => conflit.column('utilisateurId').doUpdateSet(valeurs))
      .execute();
    res.json(await moi(bd, utilisateurId));
  });

  return routes;
}
