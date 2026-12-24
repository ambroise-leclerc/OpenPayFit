import crypto from 'node:crypto';
import { Router } from 'express';
import type { Response } from 'express';
import {
  bornesPeriode,
  calculerPaie,
  composerPeriode,
  CUMULS_VIDES,
  decomposerPeriode,
  formaterEuros,
  libellePeriode,
  periodeSuivante,
} from '@openpayfit/paie';
import type { Conges, Cumuls, DocumentBulletin, EntreePaie, Periode } from '@openpayfit/paie';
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
import type { Messagerie } from '../messagerie';
import { structureDe, utilisateurDe } from './comptes';
import { genererEcritures } from './ecritures';
import { genererPdf } from './pdf';
import { listerSalaries } from './salaries';
import { genererVirements } from './virements';

const VARIABLES_VIDES: Variables = {
  primes: [],
  heuresAbsence: 0,
  heuresMaladie: 0,
  heuresAssimilees: 0,
  remboursements: [],
  heuresMajorees: [],
  conges: [],
};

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
  // Les variables enregistrées avant l'ajout d'un champ sont complétées par ses valeurs vides.
  return ligne
    ? { ...VARIABLES_VIDES, ...(JSON.parse(ligne.contenu) as Partial<Variables>) }
    : VARIABLES_VIDES;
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

/**
 * Compteurs de congés à la fin du mois précédent : ceux du dernier bulletin validé, quelle
 * que soit l'année ; à défaut, la situation de départ portée sur la fiche (PAIE-CPA-005).
 */
async function congesAnterieurs(
  bd: Base,
  salarie: SalarieEnregistre,
  periode: Periode,
): Promise<Conges | undefined> {
  const bulletins = await bd
    .selectFrom('bulletin')
    .select('document')
    .where('salarieId', '=', salarie.id)
    .where('periode', '<', periode)
    .orderBy('periode', 'desc')
    .execute();
  const paies = bulletins.map((bulletin) => lireDocument(bulletin.document).paie);
  const depart = salarie.congesInitiaux;
  const compteurs = paies[0]?.conges?.compteurs;
  if (compteurs) {
    // Les bulletins antérieurs au suivi du contrat n'en portent pas le brut : on le reconstitue.
    const brutContrat =
      compteurs.brutContrat ??
      (depart?.brutContrat ?? 0) + paies.reduce((somme, paie) => somme + paie.brut, 0);
    return { ...compteurs, brutContrat };
  }
  if (!depart) return undefined;
  return {
    reliquat: 0,
    precedente: { acquis: depart.acquis, pris: depart.pris, brut: depart.brut },
    enCours: { acquis: depart.enCours, pris: 0, brut: depart.brutEnCours },
    brutContrat: depart.brutContrat,
  };
}

function entreePaie(
  structure: TableStructure,
  salarie: SalarieEnregistre,
  variables: Variables,
  periode: Periode,
  cumuls: Cumuls,
  conges: Conges | undefined,
): EntreePaie {
  const { fin } = bornesPeriode(periode);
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
      moinsDe20Salaries: structure.moinsDeVingtSalaries === 1,
    },
    statut: salarie.statut,
    heuresMensuelles: salarie.heuresMensuelles,
    salaireBase: salarie.salaireBase,
    primes: variables.primes,
    heuresAbsence: variables.heuresAbsence,
    heuresMaladie: variables.heuresMaladie,
    heuresAssimilees: variables.heuresAssimilees,
    heuresMajorees: variables.heuresMajorees,
    conges: variables.conges,
    congesAnterieurs: conges,
    reglesConges: {
      unite: structure.congesUnite,
      moisDebutReference: structure.congesMoisReference,
      fractionnement: structure.congesFractionnement === 1,
    },
    // La dernière paie du salarié solde ses congés (PAIE-CPA-011).
    ...(salarie.dateSortie !== null &&
      salarie.dateSortie <= fin && {
        finDeContrat: {
          cdd: salarie.contrat === 'cdd',
          indemniteFinContrat: salarie.indemniteFinContrat,
        },
      }),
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
    paie: calculerPaie(
      entreePaie(
        structure,
        salarie,
        variables,
        periode,
        cumuls,
        await congesAnterieurs(bd, salarie, periode),
      ),
    ),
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

/**
 * Récapitulatif envoyé au titulaire du compte : une trace de la validation, sans donnée
 * nominative de salarié. Un échec d'envoi ne remet pas en cause la paie validée.
 */
async function notifierValidation(
  bd: Base,
  messagerie: Messagerie,
  utilisateurId: string,
  paie: Paie,
) {
  try {
    const utilisateur = await bd
      .selectFrom('utilisateur')
      .select(['nom', 'email'])
      .where('id', '=', utilisateurId)
      .executeTakeFirstOrThrow();
    const net = paie.lignes.reduce((somme, ligne) => somme + ligne.paie.netAPayer, 0);
    const cout = paie.lignes.reduce((somme, ligne) => somme + ligne.paie.totalVerseEmployeur, 0);
    await messagerie.envoyer({
      a: utilisateur.email,
      sujet: `Paie de ${libellePeriode(paie.periode)} validée`,
      texte:
        `Bonjour ${utilisateur.nom},\n\n` +
        `La paie de ${libellePeriode(paie.periode)} est validée.\n` +
        `Bulletins édités : ${paie.lignes.length}\n` +
        `Net à verser : ${formaterEuros(net)}\n` +
        `Coût total employeur : ${formaterEuros(cout)}\n` +
        `Date de paiement : ${paie.datePaiement?.split('-').reverse().join('/')}\n\n` +
        'Il vous reste à remettre les bulletins et à virer les salaires.',
    });
  } catch (cause) {
    console.error('Envoi du récapitulatif de paie impossible', cause);
  }
}

export function routesPaies(bd: Base, messagerie: Messagerie): Router {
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
    const absences = variables.heuresAbsence + variables.heuresMaladie + variables.heuresAssimilees;
    if (absences > salarie.heuresMensuelles) {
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
    const paie = await lirePaie(bd, structure, periode);
    await notifierValidation(bd, messagerie, utilisateurDe(res), paie);
    res.status(201).json(paie);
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

  routes.get('/paies/:periode/virements.xml', async (req, res) => {
    const structure = await structureDe(bd, utilisateurDe(res));
    const periode = periodeDe(req.params.periode);
    const paie = await bd
      .selectFrom('paie')
      .select(['id', 'datePaiement'])
      .where('structureId', '=', structure.id)
      .where('periode', '=', periode)
      .executeTakeFirst();
    if (!paie) throw introuvable('Paie validée');
    if (structure.iban === null) {
      throw new ErreurHttp(409, 'Renseignez l’IBAN de la structure pour préparer les virements.');
    }
    const bulletins = await bd
      .selectFrom('bulletin')
      .innerJoin('salarie', 'salarie.id', 'bulletin.salarieId')
      .select(['bulletin.id', 'bulletin.document', 'salarie.iban'])
      .where('bulletin.paieId', '=', paie.id)
      .orderBy('salarie.nom')
      .orderBy('salarie.prenom')
      .execute();
    const aPayer = bulletins
      .map((b) => ({ id: b.id, iban: b.iban, document: lireDocument(b.document) }))
      .filter((b) => b.document.paie.netAPayer > 0);
    // Un salarié oublié dans la remise ne serait pas payé : mieux vaut refuser et le dire.
    const sansIban = aPayer.filter((b) => b.iban === null);
    if (sansIban.length > 0) {
      const noms = sansIban.map((b) => `${b.document.salarie.prenom} ${b.document.salarie.nom}`);
      throw new ErreurHttp(409, `IBAN manquant pour : ${noms.join(', ')}.`);
    }
    if (aPayer.length === 0) throw new ErreurHttp(409, 'Aucun salaire à virer sur ce mois.');
    const xml = genererVirements({
      reference: `PAIE${paie.id}`,
      periode,
      dateExecution: paie.datePaiement,
      creeLe: new Date().toISOString(),
      donneur: { nom: structure.raisonSociale, iban: structure.iban },
      virements: aPayer.map((b) => ({
        reference: b.id,
        nom: `${b.document.salarie.prenom} ${b.document.salarie.nom}`,
        iban: b.iban!,
        montant: b.document.paie.netAPayer,
      })),
    });
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="virements-${periode}.xml"`);
    res.send(xml);
  });

  routes.get('/paies/:periode/ecritures.txt', async (req, res) => {
    const structure = await structureDe(bd, utilisateurDe(res));
    const periode = periodeDe(req.params.periode);
    const bulletins = await bd
      .selectFrom('bulletin')
      .innerJoin('paie', 'paie.id', 'bulletin.paieId')
      .select(['bulletin.document', 'paie.valideeLe'])
      .where('paie.structureId', '=', structure.id)
      .where('paie.periode', '=', periode)
      .execute();
    if (bulletins.length === 0) throw introuvable('Paie validée');
    const documents = bulletins.map((b) => lireDocument(b.document));
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="ecritures-paie-${periode}.txt"`);
    res.send(genererEcritures(periode, bulletins[0]!.valideeLe, documents));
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
