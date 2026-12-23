import crypto from 'node:crypto';
import { Router } from 'express';
import type { Response } from 'express';
import {
  bornesPeriode,
  calculerPaie,
  composerPeriode,
  CUMULS_VIDES,
  decomposerPeriode,
  libellePeriode,
  periodeSuivante,
} from '@openpayfit/paie';
import type { Cumuls, DocumentBulletin, EntreePaie, Periode } from '@openpayfit/paie';
import type { Base, TableStructure } from '../bd/base';
import * as contrats from '../contrats';
import type {
  LignePaie,
  Paie,
  ResumePaie,
  SalarieEnregistre,
  TableauDeBord,
  Variables,
} from '../contrats';
import { ErreurHttp, introuvable } from '../http/erreurs';
import { structureDe, utilisateurDe } from './comptes';
import { genererPdf } from './pdf';
import { listerSalaries } from './salaries';

const VARIABLES_VIDES: Variables = { primes: [], heuresAbsence: 0, remboursements: [] };

const lireDocument = (json: string) => JSON.parse(json) as DocumentBulletin;

/** Salariés présents au moins un jour sur la période. */
async function salariesPresents(bd: Base, structureId: string, periode: Periode) {
  const { debut, fin } = bornesPeriode(periode);
  const salaries = await listerSalaries(bd, structureId);
  return salaries.filter(
    (s) => s.dateEntree <= fin && (s.dateSortie === null || s.dateSortie >= debut),
  );
}

async function lireVariables(bd: Base, salarieId: string, periode: Periode): Promise<Variables> {
  const ligne = await bd
    .selectFrom('variables')
    .select('contenu')
    .where('salarieId', '=', salarieId)
    .where('periode', '=', periode)
    .executeTakeFirst();
  return ligne ? (JSON.parse(ligne.contenu) as Variables) : VARIABLES_VIDES;
}

/** Cumuls depuis janvier : ceux du dernier bulletin validé de l'année (PAIE-CUM-001). */
async function cumulsAnterieurs(bd: Base, salarieId: string, periode: Periode): Promise<Cumuls> {
  const { annee } = decomposerPeriode(periode);
  const dernier = await bd
    .selectFrom('bulletin')
    .select('document')
    .where('salarieId', '=', salarieId)
    .where('periode', '>=', composerPeriode(annee, 1))
    .where('periode', '<', periode)
    .orderBy('periode', 'desc')
    .executeTakeFirst();
  return dernier ? lireDocument(dernier.document).paie.cumuls : CUMULS_VIDES;
}

function entreePaie(
  structure: TableStructure,
  salarie: SalarieEnregistre,
  variables: Variables,
  periode: Periode,
  cumuls: Cumuls,
): EntreePaie {
  const sante =
    salarie.dispenseSante ||
    structure.santePartSalariale === null ||
    structure.santePartPatronale === null
      ? null
      : {
          partSalariale: structure.santePartSalariale,
          partPatronale: structure.santePartPatronale,
        };
  return {
    periode,
    employeur: {
      effectif: structure.effectif,
      tauxAtmp: structure.tauxAtmp,
      assujettiTaxeApprentissage: structure.assujettiTaxeApprentissage === 1,
      tauxVersementMobilite: structure.tauxVersementMobilite,
    },
    statut: salarie.statut,
    heuresMensuelles: salarie.heuresMensuelles,
    salaireBase: salarie.salaireBase,
    primes: variables.primes,
    heuresAbsence: variables.heuresAbsence,
    remboursements: variables.remboursements,
    complementaireSante: sante,
    tauxImpot: salarie.tauxImpot,
    cumulsAnterieurs: cumuls,
  };
}

function composerDocument(
  structure: TableStructure,
  salarie: SalarieEnregistre,
  paie: DocumentBulletin['paie'],
  datePaiement: string,
): DocumentBulletin {
  return {
    periode: paie.periode,
    datePaiement,
    employeur: {
      raisonSociale: structure.raisonSociale,
      adresse: structure.adresse,
      codePostal: structure.codePostal,
      ville: structure.ville,
      siret: structure.siret,
      codeNaf: structure.codeNaf,
      conventionCollective: structure.conventionCollective,
    },
    salarie: {
      prenom: salarie.prenom,
      nom: salarie.nom,
      adresse: salarie.adresse,
      codePostal: salarie.codePostal,
      ville: salarie.ville,
      numeroSecuriteSociale: salarie.numeroSecuriteSociale,
      matricule: salarie.matricule,
      emploi: salarie.emploi,
      classification: salarie.classification,
      statut: salarie.statut,
      contrat: salarie.contrat,
      dateEntree: salarie.dateEntree,
    },
    paie,
  };
}

async function dernierePaieValidee(bd: Base, structureId: string): Promise<Periode | null> {
  const ligne = await bd
    .selectFrom('paie')
    .select('periode')
    .where('structureId', '=', structureId)
    .orderBy('periode', 'desc')
    .executeTakeFirst();
  return ligne?.periode ?? null;
}

/** Calcule le brouillon d'un salarié à partir de sa fiche, de ses variables et de ses cumuls. */
async function calculerLigne(
  bd: Base,
  structure: TableStructure,
  salarie: SalarieEnregistre,
  periode: Periode,
): Promise<LignePaie> {
  const variables = await lireVariables(bd, salarie.id, periode);
  const cumuls = await cumulsAnterieurs(bd, salarie.id, periode);
  return {
    salarie: { id: salarie.id, prenom: salarie.prenom, nom: salarie.nom, emploi: salarie.emploi },
    bulletinId: null,
    variables,
    paie: calculerPaie(entreePaie(structure, salarie, variables, periode, cumuls)),
  };
}

/**
 * Les paies se valident dans l'ordre, sans sauter de mois : les cumuls annuels
 * de chaque bulletin dépendent du précédent (PAIE-CUM-002).
 */
function blocage(periode: Periode, derniere: Periode | null, salaries: number): string | null {
  if (derniere !== null && periode !== periodeSuivante(derniere)) {
    return `La prochaine paie à valider est celle de ${libellePeriode(periodeSuivante(derniere))}.`;
  }
  if (salaries === 0) return 'Aucun salarié n’est présent sur ce mois.';
  return null;
}

export async function lirePaie(
  bd: Base,
  structure: TableStructure,
  periode: Periode,
): Promise<Paie> {
  const derniere = await dernierePaieValidee(bd, structure.id);
  const validee = await bd
    .selectFrom('paie')
    .selectAll()
    .where('structureId', '=', structure.id)
    .where('periode', '=', periode)
    .executeTakeFirst();

  if (validee) {
    const bulletins = await bd
      .selectFrom('bulletin')
      .select(['id', 'salarieId', 'document'])
      .where('paieId', '=', validee.id)
      .execute();
    const lignes: LignePaie[] = [];
    for (const bulletin of bulletins) {
      const document = lireDocument(bulletin.document);
      lignes.push({
        salarie: {
          id: bulletin.salarieId,
          prenom: document.salarie.prenom,
          nom: document.salarie.nom,
          emploi: document.salarie.emploi,
        },
        bulletinId: bulletin.id,
        variables: await lireVariables(bd, bulletin.salarieId, periode),
        paie: document.paie,
      });
    }
    lignes.sort((a, b) => a.salarie.nom.localeCompare(b.salarie.nom, 'fr'));
    return {
      periode,
      statut: 'validee',
      datePaiement: validee.datePaiement,
      rouvrable: derniere === periode,
      blocage: null,
      lignes,
    };
  }

  const salaries = await salariesPresents(bd, structure.id, periode);
  const lignes: LignePaie[] = [];
  for (const salarie of salaries) lignes.push(await calculerLigne(bd, structure, salarie, periode));
  return {
    periode,
    statut: 'brouillon',
    datePaiement: null,
    rouvrable: false,
    blocage: blocage(periode, derniere, salaries.length),
    lignes,
  };
}

async function validerPaie(
  bd: Base,
  structure: TableStructure,
  periode: Periode,
  datePaiement: string,
) {
  const brouillon = await lirePaie(bd, structure, periode);
  if (brouillon.statut === 'validee') throw new ErreurHttp(409, 'Cette paie est déjà validée.');
  if (brouillon.blocage) throw new ErreurHttp(409, brouillon.blocage);
  const salaries = await salariesPresents(bd, structure.id, periode);

  await bd.transaction().execute(async (transaction) => {
    const paieId = crypto.randomUUID();
    await transaction
      .insertInto('paie')
      .values({
        id: paieId,
        structureId: structure.id,
        periode,
        datePaiement,
        valideeLe: new Date().toISOString(),
      })
      .execute();
    for (const ligne of brouillon.lignes) {
      const salarie = salaries.find((s) => s.id === ligne.salarie.id)!;
      await transaction
        .insertInto('bulletin')
        .values({
          id: crypto.randomUUID(),
          paieId,
          salarieId: salarie.id,
          periode,
          document: JSON.stringify(composerDocument(structure, salarie, ligne.paie, datePaiement)),
        })
        .execute();
    }
  });
}

async function tableauDeBord(bd: Base, structure: TableStructure): Promise<TableauDeBord> {
  const lignes = await bd
    .selectFrom('paie')
    .innerJoin('bulletin', 'bulletin.paieId', 'paie.id')
    .select(['paie.periode', 'bulletin.document'])
    .where('paie.structureId', '=', structure.id)
    .orderBy('paie.periode', 'desc')
    .execute();
  const paies = new Map<Periode, ResumePaie>();
  for (const ligne of lignes) {
    const { paie } = lireDocument(ligne.document);
    const resume = paies.get(ligne.periode) ?? {
      periode: ligne.periode,
      statut: 'validee' as const,
      salaries: 0,
      netAPayer: 0,
      totalVerseEmployeur: 0,
    };
    resume.salaries += 1;
    resume.netAPayer += paie.netAPayer;
    resume.totalVerseEmployeur += paie.totalVerseEmployeur;
    paies.set(ligne.periode, resume);
  }
  const derniere = await dernierePaieValidee(bd, structure.id);
  const maintenant = new Date();
  return {
    periodeCourante: derniere
      ? periodeSuivante(derniere)
      : composerPeriode(maintenant.getFullYear(), maintenant.getMonth() + 1),
    paies: [...paies.values()],
  };
}

function envoyerPdf(res: Response, nom: string, documents: DocumentBulletin[], projet = false) {
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${nom}.pdf"`);
  genererPdf(documents, { projet }).pipe(res);
}

const nomFichier = (document: DocumentBulletin) =>
  `bulletin-${document.periode}-${document.salarie.nom}-${document.salarie.prenom}`
    .normalize('NFD')
    .replace(/[^\w-]/g, '')
    .toLowerCase();

export function routesPaies(bd: Base): Router {
  const routes = Router();
  const periodeDe = (valeur: unknown) => contrats.periode.parse(valeur);

  routes.get('/tableau-de-bord', async (_req, res) => {
    res.json(await tableauDeBord(bd, await structureDe(bd, utilisateurDe(res))));
  });

  routes.get('/paies/:periode', async (req, res) => {
    const structure = await structureDe(bd, utilisateurDe(res));
    res.json(await lirePaie(bd, structure, periodeDe(req.params.periode)));
  });

  routes.put('/paies/:periode/salaries/:salarieId', async (req, res) => {
    const structure = await structureDe(bd, utilisateurDe(res));
    const periode = periodeDe(req.params.periode);
    const variables = contrats.variables.parse(req.body);
    const salarie = (await salariesPresents(bd, structure.id, periode)).find(
      (s) => s.id === req.params.salarieId,
    );
    if (!salarie) throw introuvable('Salarié');
    const validee = await bd
      .selectFrom('paie')
      .select('id')
      .where('structureId', '=', structure.id)
      .where('periode', '=', periode)
      .executeTakeFirst();
    if (validee) throw new ErreurHttp(409, 'Cette paie est validée : rouvrez-la pour la modifier.');
    if (variables.heuresAbsence > salarie.heuresMensuelles) {
      throw new ErreurHttp(400, 'Certaines informations sont à corriger.', {
        heuresAbsence: 'Plus d’heures d’absence que d’heures au contrat.',
      });
    }
    const contenu = JSON.stringify(variables);
    await bd
      .insertInto('variables')
      .values({ salarieId: salarie.id, periode, contenu })
      .onConflict((conflit) => conflit.columns(['salarieId', 'periode']).doUpdateSet({ contenu }))
      .execute();
    res.json(await calculerLigne(bd, structure, salarie, periode));
  });

  routes.post('/paies/:periode/validation', async (req, res) => {
    const structure = await structureDe(bd, utilisateurDe(res));
    const periode = periodeDe(req.params.periode);
    const { datePaiement } = contrats.validation.parse(req.body);
    await validerPaie(bd, structure, periode, datePaiement);
    res.status(201).json(await lirePaie(bd, structure, periode));
  });

  routes.delete('/paies/:periode/validation', async (req, res) => {
    const structure = await structureDe(bd, utilisateurDe(res));
    const periode = periodeDe(req.params.periode);
    if ((await dernierePaieValidee(bd, structure.id)) !== periode) {
      throw new ErreurHttp(409, 'Seule la dernière paie validée peut être rouverte.');
    }
    await bd
      .deleteFrom('paie')
      .where('structureId', '=', structure.id)
      .where('periode', '=', periode)
      .execute();
    res.json(await lirePaie(bd, structure, periode));
  });

  routes.get('/paies/:periode/salaries/:salarieId/apercu.pdf', async (req, res) => {
    const structure = await structureDe(bd, utilisateurDe(res));
    const periode = periodeDe(req.params.periode);
    const salarie = (await salariesPresents(bd, structure.id, periode)).find(
      (s) => s.id === req.params.salarieId,
    );
    if (!salarie) throw introuvable('Salarié');
    const ligne = await calculerLigne(bd, structure, salarie, periode);
    const document = composerDocument(structure, salarie, ligne.paie, bornesPeriode(periode).fin);
    envoyerPdf(res, `apercu-${nomFichier(document)}`, [document], true);
  });

  routes.get('/paies/:periode/bulletins.pdf', async (req, res) => {
    const structure = await structureDe(bd, utilisateurDe(res));
    const periode = periodeDe(req.params.periode);
    const bulletins = await bd
      .selectFrom('bulletin')
      .innerJoin('paie', 'paie.id', 'bulletin.paieId')
      .select('bulletin.document')
      .where('paie.structureId', '=', structure.id)
      .where('paie.periode', '=', periode)
      .execute();
    if (bulletins.length === 0) throw introuvable('Paie validée');
    const documents = bulletins
      .map((b) => lireDocument(b.document))
      .sort((a, b) => a.salarie.nom.localeCompare(b.salarie.nom, 'fr'));
    envoyerPdf(res, `bulletins-${periode}`, documents);
  });

  routes.get('/bulletins/:id.pdf', async (req, res) => {
    const structure = await structureDe(bd, utilisateurDe(res));
    const bulletin = await bd
      .selectFrom('bulletin')
      .innerJoin('paie', 'paie.id', 'bulletin.paieId')
      .select('bulletin.document')
      .where('bulletin.id', '=', req.params.id)
      .where('paie.structureId', '=', structure.id)
      .executeTakeFirst();
    if (!bulletin) throw introuvable('Bulletin');
    const document = lireDocument(bulletin.document);
    envoyerPdf(res, nomFichier(document), [document]);
  });

  return routes;
}
