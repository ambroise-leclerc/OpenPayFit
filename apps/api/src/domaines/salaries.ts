import crypto from 'node:crypto';
import { Router } from 'express';
import type { Selectable } from 'kysely';
import type { Base, TableSalarie } from '../bd/base';
import * as contrats from '../contrats';
import type { SalarieEnregistre } from '../contrats';
import { ErreurHttp, introuvable } from '../http/erreurs';
import { structureDe, utilisateurDe } from './comptes';

export function versSalarie(ligne: Selectable<TableSalarie>): SalarieEnregistre {
  return {
    id: ligne.id,
    matricule: ligne.matricule,
    prenom: ligne.prenom,
    nom: ligne.nom,
    numeroSecuriteSociale: ligne.numeroSecuriteSociale,
    adresse: ligne.adresse,
    codePostal: ligne.codePostal,
    ville: ligne.ville,
    emploi: ligne.emploi,
    classification: ligne.classification,
    statut: ligne.statut,
    contrat: ligne.contrat,
    dateEntree: ligne.dateEntree,
    dateSortie: ligne.dateSortie,
    heuresMensuelles: ligne.heuresMensuelles,
    salaireBase: ligne.salaireBase,
    tauxImpot: ligne.tauxImpot,
    dispenseSante: ligne.dispenseSante === 1,
    indemniteFinContrat: ligne.indemniteFinContrat === 1,
    iban: ligne.iban,
    congesInitiaux: ligne.congesInitiaux
      ? (JSON.parse(ligne.congesInitiaux) as SalarieEnregistre['congesInitiaux'])
      : null,
  };
}

export async function listerSalaries(bd: Base, structureId: string): Promise<SalarieEnregistre[]> {
  const lignes = await bd
    .selectFrom('salarie')
    .selectAll()
    .where('structureId', '=', structureId)
    .orderBy('nom')
    .orderBy('prenom')
    .execute();
  return lignes.map(versSalarie);
}

export function routesSalaries(bd: Base): Router {
  const routes = Router();

  const verifierMatricule = async (structureId: string, matricule: string, saufId?: string) => {
    const doublon = await bd
      .selectFrom('salarie')
      .select('id')
      .where('structureId', '=', structureId)
      .where('matricule', '=', matricule)
      .executeTakeFirst();
    if (doublon && doublon.id !== saufId) {
      throw new ErreurHttp(409, 'Ce matricule est déjà attribué.', {
        matricule: 'Matricule déjà attribué.',
      });
    }
  };

  routes.get('/', async (_req, res) => {
    const structure = await structureDe(bd, utilisateurDe(res));
    res.json(await listerSalaries(bd, structure.id));
  });

  routes.post('/', async (req, res) => {
    const structure = await structureDe(bd, utilisateurDe(res));
    const { dispenseSante, indemniteFinContrat, congesInitiaux, ...donnees } =
      contrats.salarie.parse(req.body);
    await verifierMatricule(structure.id, donnees.matricule);
    const id = crypto.randomUUID();
    await bd
      .insertInto('salarie')
      .values({
        id,
        structureId: structure.id,
        creeLe: new Date().toISOString(),
        dispenseSante: dispenseSante ? 1 : 0,
        indemniteFinContrat: indemniteFinContrat ? 1 : 0,
        congesInitiaux: congesInitiaux ? JSON.stringify(congesInitiaux) : null,
        ...donnees,
      })
      .execute();
    res.status(201).json({
      id,
      dispenseSante,
      indemniteFinContrat,
      congesInitiaux,
      ...donnees,
    } satisfies SalarieEnregistre);
  });

  routes.put('/:id', async (req, res) => {
    const structure = await structureDe(bd, utilisateurDe(res));
    const { dispenseSante, indemniteFinContrat, congesInitiaux, ...donnees } =
      contrats.salarie.parse(req.body);
    await verifierMatricule(structure.id, donnees.matricule, req.params.id);
    const resultat = await bd
      .updateTable('salarie')
      .set({
        ...donnees,
        dispenseSante: dispenseSante ? 1 : 0,
        indemniteFinContrat: indemniteFinContrat ? 1 : 0,
        congesInitiaux: congesInitiaux ? JSON.stringify(congesInitiaux) : null,
      })
      .where('id', '=', req.params.id)
      .where('structureId', '=', structure.id)
      .executeTakeFirst();
    if (resultat.numUpdatedRows === 0n) throw introuvable('Salarié');
    res.json({
      id: req.params.id,
      dispenseSante,
      indemniteFinContrat,
      congesInitiaux,
      ...donnees,
    } satisfies SalarieEnregistre);
  });

  routes.delete('/:id', async (req, res) => {
    const structure = await structureDe(bd, utilisateurDe(res));
    const bulletin = await bd
      .selectFrom('bulletin')
      .select('id')
      .where('salarieId', '=', req.params.id)
      .executeTakeFirst();
    if (bulletin) {
      throw new ErreurHttp(
        409,
        'Ce salarié a déjà des bulletins : indiquez plutôt sa date de sortie.',
      );
    }
    const resultat = await bd
      .deleteFrom('salarie')
      .where('id', '=', req.params.id)
      .where('structureId', '=', structure.id)
      .executeTakeFirst();
    if (resultat.numDeletedRows === 0n) throw introuvable('Salarié');
    res.status(204).end();
  });

  routes.get('/:id/bulletins', async (req, res) => {
    const structure = await structureDe(bd, utilisateurDe(res));
    const lignes = await bd
      .selectFrom('bulletin')
      .innerJoin('salarie', 'salarie.id', 'bulletin.salarieId')
      .select(['bulletin.id', 'bulletin.periode'])
      .where('bulletin.salarieId', '=', req.params.id)
      .where('salarie.structureId', '=', structure.id)
      .orderBy('bulletin.periode', 'desc')
      .execute();
    res.json(lignes);
  });

  return routes;
}
