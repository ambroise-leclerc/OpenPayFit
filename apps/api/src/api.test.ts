import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { creerApp } from './app';
import { ouvrirBase } from './bd/base';
import type { Paie, Salarie, Structure } from './contrats';
import type { Courriel } from './messagerie';

const STRUCTURE: Structure = {
  raisonSociale: 'Association Les Jardins Partagés',
  forme: 'association',
  siret: '732 829 320 00074',
  codeNaf: '9499z',
  adresse: '12 rue des Lilas',
  codePostal: '69003',
  ville: 'Lyon',
  conventionCollective: 'ÉCLAT (animation) — IDCC 1518',
  effectif: 'moins_11',
  tauxAtmp: 1_200,
  assujettiTaxeApprentissage: true,
  moinsDeVingtSalaries: false,
  congesUnite: 'ouvrables',
  congesMoisReference: 6,
  congesFractionnement: true,
  tauxVersementMobilite: 0,
  complementaireSante: null,
  iban: 'FR76 3000 6000 0112 3456 7890 189',
};

const SALARIE: Salarie = {
  matricule: '0001',
  prenom: 'Camille',
  nom: 'Martin',
  numeroSecuriteSociale: '2 85 05 69 123 456 88',
  adresse: '5 avenue Jean Jaurès',
  codePostal: '69007',
  ville: 'Lyon',
  emploi: 'Animatrice',
  classification: 'Groupe C',
  statut: 'non_cadre',
  contrat: 'cdi',
  dateEntree: '2025-09-01',
  dateSortie: null,
  heuresMensuelles: 15_167,
  salaireBase: 230_000,
  tauxImpot: 3_500,
  dispenseSante: false,
  indemniteFinContrat: true,
  iban: 'FR14 2004 1010 0505 0001 3M02 606',
  congesInitiaux: null,
};

type Agent = ReturnType<typeof request.agent>;

let app: ReturnType<typeof creerApp>;
/** Courriels « envoyés » pendant le test. */
let courriels: Courriel[];

async function inscrire(email = 'tresoriere@exemple.org'): Promise<Agent> {
  const agent = request.agent(app);
  await agent
    .post('/api/inscription')
    .send({ nom: 'Dominique Durand', email, motDePasse: 'un-mot-de-passe-long' })
    .expect(201);
  return agent;
}

/** Compte avec structure et un salarié : le point de départ de la plupart des scénarios. */
async function preparer(): Promise<{ agent: Agent; salarieId: string }> {
  const agent = await inscrire();
  await agent.put('/api/structure').send(STRUCTURE).expect(200);
  const reponse = await agent.post('/api/salaries').send(SALARIE).expect(201);
  return { agent, salarieId: reponse.body.id as string };
}

beforeEach(() => {
  courriels = [];
  app = creerApp({
    bd: ouvrirBase(':memory:'),
    urlPublique: 'https://paie.exemple.org',
    messagerie: {
      envoyer(courriel) {
        courriels.push(courriel);
        return Promise.resolve();
      },
    },
  });
});

describe('comptes et sessions', () => {
  it('CPT-001 : inscrit, ouvre une session par cookie HttpOnly et ne renvoie jamais le mot de passe', async () => {
    const reponse = await request(app)
      .post('/api/inscription')
      .send({ nom: 'Dominique', email: 'd@exemple.org', motDePasse: 'un-mot-de-passe-long' })
      .expect(201);
    const cookie = String(reponse.headers['set-cookie']);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/);
    expect(JSON.stringify(reponse.body)).not.toMatch(/motDePasse|scrypt/);
    expect(reponse.body.structure).toBeNull();
  });

  it('CPT-002 : refuse un mot de passe court et une adresse déjà prise', async () => {
    const court = await request(app)
      .post('/api/inscription')
      .send({ nom: 'D', email: 'd@exemple.org', motDePasse: 'court' })
      .expect(400);
    expect(court.body.champs.motDePasse).toBeDefined();
    await inscrire('d@exemple.org');
    await request(app)
      .post('/api/inscription')
      .send({ nom: 'D', email: 'D@exemple.org', motDePasse: 'un-mot-de-passe-long' })
      .expect(409);
  });

  it('CPT-003 : connecte, déconnecte et protège les routes', async () => {
    const agent = await inscrire();
    await agent.post('/api/deconnexion').expect(204);
    await agent.get('/api/moi').expect(401);
    await agent
      .post('/api/connexion')
      .send({ email: 'tresoriere@exemple.org', motDePasse: 'mauvais' })
      .expect(401);
    await agent
      .post('/api/connexion')
      .send({ email: 'tresoriere@exemple.org', motDePasse: 'un-mot-de-passe-long' })
      .expect(200);
    await agent.get('/api/moi').expect(200);
    await request(app).get('/api/salaries').expect(401);
  });
});

describe('structure et salariés', () => {
  it('STR-001 : enregistre la structure en normalisant SIRET et code APE', async () => {
    const agent = await inscrire();
    await agent.get('/api/salaries').expect(409);
    const reponse = await agent.put('/api/structure').send(STRUCTURE).expect(200);
    expect(reponse.body.structure).toMatchObject({ siret: '73282932000074', codeNaf: '9499Z' });
  });

  it('STR-002 : signale champ par champ ce qui est à corriger', async () => {
    const agent = await inscrire();
    const reponse = await agent
      .put('/api/structure')
      .send({ ...STRUCTURE, siret: '12345678901234', codePostal: '6900' })
      .expect(400);
    expect(Object.keys(reponse.body.champs).sort()).toEqual(['codePostal', 'siret']);
  });

  it('STR-003 : les réglages de la structure se retrouvent dans le calcul', async () => {
    const { agent } = await preparer();
    const codes = async () => {
      const paie = (await agent.get('/api/paies/2026-01').expect(200)).body as Paie;
      return paie.lignes[0]!.paie.cotisations.map((c) => c.code);
    };
    expect(await codes()).toContain('taxe_apprentissage');
    expect(await codes()).not.toContain('complementaire_sante');
    await agent
      .put('/api/structure')
      .send({
        ...STRUCTURE,
        assujettiTaxeApprentissage: false,
        complementaireSante: { partSalariale: 2_500, partPatronale: 2_500 },
      })
      .expect(200);
    expect(await codes()).not.toContain('taxe_apprentissage');
    expect(await codes()).toContain('complementaire_sante');
  });

  it('SAL-003 : un salarié sans bulletin se supprime, un salarié payé se conserve', async () => {
    const { agent, salarieId } = await preparer();
    const autre = await agent
      .post('/api/salaries')
      .send({ ...SALARIE, matricule: '0002' })
      .expect(201);
    await agent.delete(`/api/salaries/${autre.body.id}`).expect(204);
    await agent
      .post('/api/paies/2026-01/validation')
      .send({ datePaiement: '2026-01-30' })
      .expect(201);
    const refus = await agent.delete(`/api/salaries/${salarieId}`).expect(409);
    expect(refus.body.erreur).toMatch(/date de sortie/);
    expect((await agent.get(`/api/salaries/${salarieId}/bulletins`).expect(200)).body).toHaveLength(
      1,
    );
  });

  it('SAL-001 : vérifie la clé du numéro de sécurité sociale et l’unicité du matricule', async () => {
    const { agent } = await preparer();
    const invalide = await agent
      .post('/api/salaries')
      .send({ ...SALARIE, matricule: '0002', numeroSecuriteSociale: '285056912345600' })
      .expect(400);
    expect(invalide.body.champs.numeroSecuriteSociale).toBeDefined();
    await agent.post('/api/salaries').send(SALARIE).expect(409);
  });

  it('SAL-002 : cloisonne les données entre comptes', async () => {
    const { salarieId } = await preparer();
    const autre = await inscrire('autre@exemple.org');
    await autre.put('/api/structure').send(STRUCTURE).expect(200);
    expect((await autre.get('/api/salaries').expect(200)).body).toEqual([]);
    await autre.put(`/api/salaries/${salarieId}`).send(SALARIE).expect(404);
    await autre.delete(`/api/salaries/${salarieId}`).expect(404);
  });
});

describe('paie mensuelle', () => {
  it('PAIE-BRO-001 : calcule un brouillon à la volée, sans rien figer', async () => {
    const { agent } = await preparer();
    const paie = (await agent.get('/api/paies/2026-01').expect(200)).body as Paie;
    expect(paie).toMatchObject({ statut: 'brouillon', blocage: null });
    expect(paie.lignes).toHaveLength(1);
    expect(paie.lignes[0]!.paie.brut).toBe(230_000);
    expect(paie.lignes[0]!.bulletinId).toBeNull();
  });

  it('PAIE-BRO-002 : ne retient que les salariés présents sur le mois', async () => {
    const { agent } = await preparer();
    expect((await agent.get('/api/paies/2025-08')).body.lignes).toHaveLength(0);
    expect((await agent.get('/api/paies/2025-08')).body.blocage).toMatch(/Aucun salarié/);
  });

  it('PAIE-VAR-001 : recalcule dès que les éléments du mois changent', async () => {
    const { agent, salarieId } = await preparer();
    const reponse = await agent
      .put(`/api/paies/2026-01/salaries/${salarieId}`)
      .send({
        primes: [{ libelle: 'Prime exceptionnelle', montant: 15_000 }],
        heuresAbsence: 0,
        remboursements: [{ libelle: 'Frais de transports', montant: 4_410 }],
      })
      .expect(200);
    expect(reponse.body.paie.brut).toBe(245_000);
    expect(reponse.body.paie.netAvantImpot - reponse.body.paie.netSocial).toBe(4_410);
    await agent
      .put(`/api/paies/2026-01/salaries/${salarieId}`)
      .send({ primes: [], heuresAbsence: 16_000, remboursements: [] })
      .expect(400);
  });

  it('PAIE-VAL-001 : la validation fige des bulletins insensibles aux modifications ultérieures', async () => {
    const { agent, salarieId } = await preparer();
    const validee = (
      await agent
        .post('/api/paies/2026-01/validation')
        .send({ datePaiement: '2026-01-30' })
        .expect(201)
    ).body as Paie;
    expect(validee).toMatchObject({
      statut: 'validee',
      datePaiement: '2026-01-30',
      rouvrable: true,
    });
    const net = validee.lignes[0]!.paie.netAPayer;

    await agent
      .put(`/api/salaries/${salarieId}`)
      .send({ ...SALARIE, salaireBase: 300_000, nom: 'Dupont' })
      .expect(200);
    const relue = (await agent.get('/api/paies/2026-01').expect(200)).body as Paie;
    expect(relue.lignes[0]!.paie.netAPayer).toBe(net);
    expect(relue.lignes[0]!.salarie.nom).toBe('Martin');

    await agent
      .post('/api/paies/2026-01/validation')
      .send({ datePaiement: '2026-01-30' })
      .expect(409);
    await agent
      .put(`/api/paies/2026-01/salaries/${salarieId}`)
      .send({ primes: [], heuresAbsence: 0, remboursements: [] })
      .expect(409);
    await agent.delete(`/api/salaries/${salarieId}`).expect(409);
  });

  it('PAIE-CUM-001 : reporte les cumuls annuels d’un bulletin sur le suivant', async () => {
    const { agent } = await preparer();
    await agent
      .post('/api/paies/2026-01/validation')
      .send({ datePaiement: '2026-01-30' })
      .expect(201);
    const fevrier = (await agent.get('/api/paies/2026-02').expect(200)).body as Paie;
    expect(fevrier.lignes[0]!.paie.cumuls.brut).toBe(460_000);
    expect(fevrier.lignes[0]!.paie.cumuls.plafond).toBe(801_000);
  });

  it('PAIE-CUM-002 : impose de valider les mois dans l’ordre, et ne rouvre que le dernier', async () => {
    const { agent } = await preparer();
    await agent
      .post('/api/paies/2026-01/validation')
      .send({ datePaiement: '2026-01-30' })
      .expect(201);
    const mars = await agent
      .post('/api/paies/2026-03/validation')
      .send({ datePaiement: '2026-03-31' })
      .expect(409);
    expect(mars.body.erreur).toMatch(/février 2026/);
    await agent
      .post('/api/paies/2026-02/validation')
      .send({ datePaiement: '2026-02-27' })
      .expect(201);

    await agent.delete('/api/paies/2026-01/validation').expect(409);
    const rouverte = (await agent.delete('/api/paies/2026-02/validation').expect(200)).body as Paie;
    expect(rouverte.statut).toBe('brouillon');
  });

  it('PAIE-TDB-001 : le tableau de bord propose le mois qui suit la dernière paie validée', async () => {
    const { agent } = await preparer();
    await agent
      .post('/api/paies/2026-01/validation')
      .send({ datePaiement: '2026-01-30' })
      .expect(201);
    const tableau = (await agent.get('/api/tableau-de-bord').expect(200)).body;
    expect(tableau.periodeCourante).toBe('2026-02');
    expect(tableau.paies).toHaveLength(1);
    expect(tableau.paies[0]).toMatchObject({ periode: '2026-01', salaries: 1 });
  });

  it('PAIE-BAR-003 : refuse poliment une période antérieure au premier barème', async () => {
    const { agent } = await preparer();
    const reponse = await agent.get('/api/paies/2025-12').expect(422);
    expect(reponse.body.erreur).toMatch(/Aucun barème/);
  });
});

describe('bulletins PDF', () => {
  const lirePdf = (agent: Agent, url: string) =>
    agent
      .get(url)
      .buffer(true)
      .parse((reponse, fin) => {
        const morceaux: Buffer[] = [];
        reponse.on('data', (morceau: Buffer) => morceaux.push(morceau));
        reponse.on('end', () => fin(null, Buffer.concat(morceaux)));
      });

  it('BUL-PDF-001 : édite l’aperçu, le bulletin validé et le lot du mois', async () => {
    const { agent, salarieId } = await preparer();
    const apercu = await lirePdf(
      agent,
      `/api/paies/2026-01/salaries/${salarieId}/apercu.pdf`,
    ).expect(200);
    expect(apercu.headers['content-type']).toBe('application/pdf');
    expect((apercu.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');

    await agent.get('/api/paies/2026-01/bulletins.pdf').expect(404);
    const paie = (
      await agent.post('/api/paies/2026-01/validation').send({ datePaiement: '2026-01-30' })
    ).body as Paie;
    const bulletin = await lirePdf(
      agent,
      `/api/bulletins/${paie.lignes[0]!.bulletinId}.pdf`,
    ).expect(200);
    expect(bulletin.headers['cache-control']).toBe('no-store');
    await lirePdf(agent, '/api/paies/2026-01/bulletins.pdf').expect(200);
  });

  it('BUL-PDF-002 : un bulletin validé se réédite à l’identique', async () => {
    const { agent } = await preparer();
    const paie = (
      await agent.post('/api/paies/2026-01/validation').send({ datePaiement: '2026-01-30' })
    ).body as Paie;
    const url = `/api/bulletins/${paie.lignes[0]!.bulletinId}.pdf`;
    const premier = (await lirePdf(agent, url)).body as Buffer;
    const second = (await lirePdf(agent, url)).body as Buffer;
    expect(premier.equals(second)).toBe(true);
  });

  it('BUL-PDF-003 : un bulletin n’est lisible que par son propriétaire', async () => {
    const { agent } = await preparer();
    const paie = (
      await agent.post('/api/paies/2026-01/validation').send({ datePaiement: '2026-01-30' })
    ).body as Paie;
    const autre = await inscrire('autre@exemple.org');
    await autre.put('/api/structure').send(STRUCTURE).expect(200);
    await autre.get(`/api/bulletins/${paie.lignes[0]!.bulletinId}.pdf`).expect(404);
    await request(app).get(`/api/bulletins/${paie.lignes[0]!.bulletinId}.pdf`).expect(401);
  });
});

describe('virements SEPA', () => {
  const valider = (agent: Agent) =>
    agent.post('/api/paies/2026-01/validation').send({ datePaiement: '2026-01-30' }).expect(201);

  it('PAIE-VIR-001 : après validation, produit un ordre de virements SEPA du net à payer', async () => {
    const { agent } = await preparer();
    await agent.get('/api/paies/2026-01/virements.xml').expect(404);
    const paie = (await valider(agent)).body as Paie;
    const reponse = await agent.get('/api/paies/2026-01/virements.xml').expect(200);
    expect(reponse.headers['content-type']).toMatch(/application\/xml/);
    expect(reponse.headers['content-disposition']).toMatch(
      /attachment; filename="virements-2026-01/,
    );
    const xml = reponse.text;
    const net = paie.lignes[0]!.paie.netAPayer;
    const decimal = `${Math.floor(net / 100)}.${String(net % 100).padStart(2, '0')}`;
    expect(xml).toContain('urn:iso:std:iso:20022:tech:xsd:pain.001.001.03');
    expect(xml).toContain('<NbOfTxs>1</NbOfTxs>');
    expect(xml).toContain(`<CtrlSum>${decimal}</CtrlSum>`);
    expect(xml).toContain(`<InstdAmt Ccy="EUR">${decimal}</InstdAmt>`);
    expect(xml).toContain('<ReqdExctnDt>2026-01-30</ReqdExctnDt>');
    expect(xml).toContain('<CtgyPurp><Cd>SALA</Cd></CtgyPurp>');
    expect(xml).toContain('<IBAN>FR7630006000011234567890189</IBAN>');
    expect(xml).toContain('<IBAN>FR1420041010050500013M02606</IBAN>');
    // Jeu de caractères SEPA : pas d'accent dans les noms ni le motif.
    expect(xml).toContain('<Nm>Association Les Jardins Partages</Nm>');
    expect(xml).toContain('<Ustrd>Salaire janvier 2026</Ustrd>');
    expect(xml.slice(xml.indexOf('<Document'))).toMatch(/^[\x20-\x7e\n]*$/);
  });

  it('PAIE-VIR-002 : refuse de préparer les virements tant qu’un IBAN manque, en nommant le salarié', async () => {
    const agent = await inscrire();
    await agent.put('/api/structure').send(STRUCTURE).expect(200);
    const salarie = await agent
      .post('/api/salaries')
      .send({ ...SALARIE, iban: '' })
      .expect(201);
    expect(salarie.body.iban).toBeNull();
    await valider(agent);
    const refus = await agent.get('/api/paies/2026-01/virements.xml').expect(409);
    expect(refus.body.erreur).toMatch(/IBAN manquant pour : Camille Martin/);

    await agent.put(`/api/salaries/${salarie.body.id}`).send(SALARIE).expect(200);
    await agent
      .put('/api/structure')
      .send({ ...STRUCTURE, iban: null })
      .expect(200);
    const sansCompte = await agent.get('/api/paies/2026-01/virements.xml').expect(409);
    expect(sansCompte.body.erreur).toMatch(/IBAN de la structure/);
  });

  it('PAIE-VIR-003 : vérifie la clé de l’IBAN et cloisonne le fichier entre comptes', async () => {
    const { agent } = await preparer();
    const refus = await agent
      .post('/api/salaries')
      .send({ ...SALARIE, matricule: '0002', iban: 'FR76 3000 6000 0112 3456 7890 188' })
      .expect(400);
    expect(refus.body.champs.iban).toMatch(/IBAN/);
    await valider(agent);
    const autre = await inscrire('autre@exemple.org');
    await autre.put('/api/structure').send(STRUCTURE).expect(200);
    await autre.get('/api/paies/2026-01/virements.xml').expect(404);
    await request(app).get('/api/paies/2026-01/virements.xml').expect(401);
  });
});

describe('écritures comptables', () => {
  it('PAIE-ECR-001 : exporte une écriture de paie équilibrée, aux colonnes du fichier des écritures comptables', async () => {
    const agent = await inscrire();
    await agent
      .put('/api/structure')
      .send({ ...STRUCTURE, complementaireSante: { partSalariale: 2_500, partPatronale: 2_500 } })
      .expect(200);
    const salarie = await agent.post('/api/salaries').send(SALARIE).expect(201);
    await agent
      .put(`/api/paies/2026-01/salaries/${salarie.body.id}`)
      .send({
        primes: [],
        heuresAbsence: 0,
        remboursements: [{ libelle: 'Transport', montant: 4_000 }],
      })
      .expect(200);
    await agent.get('/api/paies/2026-01/ecritures.txt').expect(404);
    const paie = (
      await agent.post('/api/paies/2026-01/validation').send({ datePaiement: '2026-01-30' })
    ).body as Paie;
    const reponse = await agent.get('/api/paies/2026-01/ecritures.txt').expect(200);
    expect(reponse.headers['content-disposition']).toMatch(/ecritures-paie-2026-01\.txt/);

    const [entete, ...lignes] = reponse.text.replace(/\r\n$/, '').split('\r\n');
    expect(entete!.split('\t')).toHaveLength(18);
    expect(entete).toMatch(/^JournalCode\tJournalLib\tEcritureNum\tEcritureDate\tCompteNum/);
    const centimes = (texte: string) => Math.round(Number(texte.replace(',', '.')) * 100);
    const comptes = new Map<string, { debit: number; credit: number }>();
    for (const ligne of lignes) {
      const colonnes = ligne.split('\t');
      expect(colonnes).toHaveLength(18);
      expect(colonnes[3]).toBe('20260131');
      comptes.set(colonnes[4]!, {
        debit: centimes(colonnes[11]!),
        credit: centimes(colonnes[12]!),
      });
    }
    const total = (sens: 'debit' | 'credit') =>
      [...comptes.values()].reduce((somme, compte) => somme + compte[sens], 0);
    expect(total('debit')).toBe(total('credit'));

    const resultat = paie.lignes[0]!.paie;
    expect(comptes.get('641100')).toEqual({ debit: resultat.brut, credit: 0 });
    expect(comptes.get('421000')).toEqual({ debit: 0, credit: resultat.netAPayer });
    expect(comptes.get('442100')).toEqual({ debit: 0, credit: resultat.impot.montant });
    expect(comptes.get('625100')).toEqual({ debit: 4_000, credit: 0 });
    expect(comptes.get('437200')).toEqual({ debit: 0, credit: 5_000 });
    // Le coût total de l'employeur se retrouve au débit.
    expect(total('debit')).toBe(resultat.totalVerseEmployeur);
  });

  it('PAIE-ECR-002 : les écritures ne sont accessibles qu’au compte de la structure', async () => {
    const { agent } = await preparer();
    await agent.post('/api/paies/2026-01/validation').send({ datePaiement: '2026-01-30' });
    const autre = await inscrire('autre@exemple.org');
    await autre.put('/api/structure').send(STRUCTURE).expect(200);
    await autre.get('/api/paies/2026-01/ecritures.txt').expect(404);
    await request(app).get('/api/paies/2026-01/ecritures.txt').expect(401);
  });
});

describe('courriels', () => {
  const MOT_DE_PASSE = 'un-mot-de-passe-long';
  const NOUVEAU = 'un-autre-mot-de-passe';
  const jetonRecu = () => /jeton=([\w-]+)/.exec(courriels.at(-1)!.texte)![1]!;

  it('CPT-004 : un lien à usage unique reçu par courriel permet de choisir un nouveau mot de passe', async () => {
    const agent = await inscrire();
    await request(app)
      .post('/api/mot-de-passe/oubli')
      .send({ email: 'Tresoriere@exemple.org' })
      .expect(204);
    expect(courriels).toHaveLength(1);
    expect(courriels[0]!.a).toBe('tresoriere@exemple.org');
    expect(courriels[0]!.texte).toContain('https://paie.exemple.org/reinitialisation?jeton=');
    const jeton = jetonRecu();

    await request(app)
      .post('/api/mot-de-passe/reinitialisation')
      .send({ jeton, motDePasse: 'court' })
      .expect(400);
    await request(app)
      .post('/api/mot-de-passe/reinitialisation')
      .send({ jeton, motDePasse: NOUVEAU })
      .expect(204);
    // Le lien ne sert qu'une fois, l'ancien mot de passe et les sessions ouvertes tombent.
    await request(app)
      .post('/api/mot-de-passe/reinitialisation')
      .send({ jeton, motDePasse: 'encore-un-autre-secret' })
      .expect(400);
    await agent.get('/api/moi').expect(401);
    const connexion = (motDePasse: string) =>
      request(app).post('/api/connexion').send({ email: 'tresoriere@exemple.org', motDePasse });
    await connexion(MOT_DE_PASSE).expect(401);
    await connexion(NOUVEAU).expect(200);
  });

  it('CPT-005 : la demande répond de la même façon pour une adresse inconnue, et un lien refait annule le précédent', async () => {
    await inscrire();
    await request(app)
      .post('/api/mot-de-passe/oubli')
      .send({ email: 'inconnue@exemple.org' })
      .expect(204);
    expect(courriels).toHaveLength(0);

    await request(app)
      .post('/api/mot-de-passe/oubli')
      .send({ email: 'tresoriere@exemple.org' })
      .expect(204);
    const premier = jetonRecu();
    await request(app)
      .post('/api/mot-de-passe/oubli')
      .send({ email: 'tresoriere@exemple.org' })
      .expect(204);
    expect(jetonRecu()).not.toBe(premier);
    const refus = await request(app)
      .post('/api/mot-de-passe/reinitialisation')
      .send({ jeton: premier, motDePasse: NOUVEAU })
      .expect(400);
    expect(refus.body.erreur).toMatch(/plus valable/);
  });

  it('PAIE-NOT-001 : la validation envoie au titulaire du compte un récapitulatif sans donnée nominative', async () => {
    const { agent } = await preparer();
    const paie = (
      await agent.post('/api/paies/2026-01/validation').send({ datePaiement: '2026-01-30' })
    ).body as Paie;
    expect(courriels).toHaveLength(1);
    const [courriel] = courriels;
    expect(courriel!.a).toBe('tresoriere@exemple.org');
    expect(courriel!.sujet).toBe('Paie de janvier 2026 validée');
    expect(courriel!.texte).toContain('Bulletins édités : 1');
    expect(courriel!.texte).toContain('30/01/2026');
    const net = (paie.lignes[0]!.paie.netAPayer / 100).toFixed(2).replace('.', ',');
    expect(courriel!.texte.replace(/\s/g, '')).toContain(net.replace(/\s/g, ''));
    expect(courriel!.texte).not.toMatch(/Martin|Camille|285056912345688/);
  });
});

describe('heures supplémentaires', () => {
  it('PAIE-HSU-007 : les heures majorées du mois se saisissent, se calculent et figurent sur le bulletin', async () => {
    const { agent, salarieId } = await preparer();
    const reponse = await agent
      .put(`/api/paies/2026-01/salaries/${salarieId}`)
      .send({
        primes: [],
        heuresAbsence: 0,
        remboursements: [],
        heuresMajorees: [{ heures: 800, majoration: 25_000 }],
      })
      .expect(200);
    // 2 300 € pour 151,67 h : 8 h à 25 % = 151,65 € ; structure de moins de 11 salariés.
    expect(reponse.body.paie.remuneration[1]).toMatchObject({
      libelle: 'Heures supplémentaires majorées à 25 %',
      montant: 15_165,
    });
    expect(reponse.body.paie.heuresMajorees).toMatchObject({
      reductionSalariale: 1_715,
      deductionPatronale: 1_200,
    });
    // Un élément du mois enregistré sans ce champ reste lisible.
    await agent
      .put(`/api/paies/2026-01/salaries/${salarieId}`)
      .send({ primes: [], heuresAbsence: 0, remboursements: [] })
      .expect(200);
    const refus = await agent
      .put(`/api/paies/2026-01/salaries/${salarieId}`)
      .send({
        primes: [],
        heuresAbsence: 0,
        remboursements: [],
        heuresMajorees: [{ heures: 800, majoration: 5_000 }],
      })
      .expect(400);
    expect(refus.body.champs['heuresMajorees.0.majoration']).toMatch(/10 %/);
  });

  it('PAIE-BAR-005 : une paie de janvier 2027 se calcule sur le plafond 2027 et avertit du barème provisoire', async () => {
    const { agent } = await preparer();
    const paie = (await agent.get('/api/paies/2027-01').expect(200)).body as Paie;
    expect(paie.lignes[0]!.paie.bareme).toBe('2027-01');
    expect(paie.lignes[0]!.paie.plafond).toBe(407_500);
    expect(paie.lignes[0]!.paie.avertissements.join(' ')).toMatch(/provisoire/);
  });

  it('STR-004 : entre 11 et 49 salariés, le seuil de 20 fixe la déduction sur les heures supplémentaires', async () => {
    const { agent, salarieId } = await preparer();
    const heures = {
      primes: [],
      heuresAbsence: 0,
      remboursements: [],
      heuresMajorees: [{ heures: 800, majoration: 25_000 }],
    };
    const deduction = async (structure: Partial<Structure>) => {
      await agent
        .put('/api/structure')
        .send({ ...STRUCTURE, effectif: 'de_11_a_49', ...structure })
        .expect(200);
      const reponse = await agent.put(`/api/paies/2026-01/salaries/${salarieId}`).send(heures);
      return reponse.body.paie.heuresMajorees.deductionPatronale as number;
    };
    expect(await deduction({ moinsDeVingtSalaries: true })).toBe(1_200);
    expect(await deduction({ moinsDeVingtSalaries: false })).toBe(400);
    // Sans réponse, le cas le moins favorable à l'employeur.
    const sansReponse: Partial<Structure> = { ...STRUCTURE, effectif: 'de_11_a_49' };
    delete sansReponse.moinsDeVingtSalaries;
    await agent.put('/api/structure').send(sansReponse).expect(200);
    const moi = await agent.get('/api/moi').expect(200);
    expect(moi.body.structure.moinsDeVingtSalaries).toBe(false);
  });
});

describe('congés payés', () => {
  const conge = {
    primes: [],
    heuresAbsence: 0,
    remboursements: [],
    conges: [{ debut: '2026-01-05', fin: '2026-01-10', jours: 600 }],
  };

  it('PAIE-CPA-005 : les compteurs partent de la fiche, puis se suivent de bulletin en bulletin, d’une année sur l’autre', async () => {
    const agent = await inscrire();
    await agent.put('/api/structure').send(STRUCTURE).expect(200);
    const salarie = await agent
      .post('/api/salaries')
      .send({
        ...SALARIE,
        congesInitiaux: {
          acquis: 3_000,
          pris: 1_800,
          brut: 2_760_000,
          enCours: 1_750,
          brutEnCours: 0,
        },
      })
      .expect(201);
    expect(salarie.body.congesInitiaux.acquis).toBe(3_000);
    const url = `/api/paies/2026-12/salaries/${salarie.body.id}`;
    const decembre = await agent
      .put(url)
      .send({ ...conge, conges: [{ debut: '2026-12-21', fin: '2026-12-26', jours: 500 }] })
      .expect(200);
    // 2 300 € × 5 / 26 = 442,31 € au maintien ; dixième : 2 760 € × 5 / 30 = 460 €.
    expect(decembre.body.paie.conges.indemnites[0]).toMatchObject({
      maintien: 44_231,
      dixieme: 46_000,
      montant: 46_000,
    });
    expect(decembre.body.paie.conges.compteurs.precedente.pris).toBe(2_300);
    expect(decembre.body.paie.conges.compteurs.enCours.acquis).toBe(2_000);

    await agent.post('/api/paies/2026-12/validation').send({ datePaiement: '2026-12-31' });
    const janvier = (await agent.get('/api/paies/2027-01').expect(200)).body as Paie;
    // Les cumuls de paie repartent de zéro en janvier, pas les congés.
    expect(janvier.lignes[0]!.paie.conges!.compteurs.precedente.pris).toBe(2_300);
    expect(janvier.lignes[0]!.paie.conges!.compteurs.enCours.acquis).toBe(2_250);
  });

  it('PAIE-CPA-006 : un congé se saisit avec ses dates, qui figurent sur le bulletin', async () => {
    const { agent, salarieId } = await preparer();
    const reponse = await agent
      .put(`/api/paies/2026-01/salaries/${salarieId}`)
      .send(conge)
      .expect(200);
    expect(reponse.body.paie.remuneration[1].libelle).toBe(
      'Absence pour congés payés du 05/01 au 10/01 (6 j)',
    );
    const refus = await agent
      .put(`/api/paies/2026-01/salaries/${salarieId}`)
      .send({ ...conge, conges: [{ debut: '2026-01-10', fin: '2026-01-05', jours: 600 }] })
      .expect(400);
    expect(refus.body.champs['conges.0.fin']).toMatch(/précéder/);
  });
});

describe('congés payés : fin de contrat et règles de la structure', () => {
  it('PAIE-CPA-014 : la dernière paie d’un contrat à durée déterminée solde les congés et verse les 10 % de fin de contrat', async () => {
    const agent = await inscrire();
    await agent.put('/api/structure').send(STRUCTURE).expect(200);
    await agent
      .post('/api/salaries')
      .send({ ...SALARIE, contrat: 'cdd', dateEntree: '2026-01-01', dateSortie: '2026-03-31' })
      .expect(201);
    for (const [periode, jour] of [
      ['2026-01', '2026-01-30'],
      ['2026-02', '2026-02-27'],
    ]) {
      const avant = (await agent.get(`/api/paies/${periode}`).expect(200)).body as Paie;
      expect(avant.lignes[0]!.paie.conges!.solde).toBeUndefined();
      await agent.post(`/api/paies/${periode}/validation`).send({ datePaiement: jour }).expect(201);
    }
    const mars = (await agent.get('/api/paies/2026-03').expect(200)).body as Paie;
    // Trois mois à 2 300 € : 690 € de fin de contrat ; congés : (6 900 € + 690 €) / 10 = 759 €.
    expect(mars.lignes[0]!.paie.conges!.solde).toEqual({
      jours: 800,
      indemniteCompensatrice: 75_900,
      indemniteFinContrat: 69_000,
    });
    expect(mars.lignes[0]!.paie.brut).toBe(230_000 + 69_000 + 75_900);
  });

  it('STR-005 : la structure choisit l’unité de décompte, le début de la période de référence et le fractionnement', async () => {
    const { agent, salarieId } = await preparer();
    const moi = await agent.get('/api/moi').expect(200);
    expect(moi.body.structure).toMatchObject({
      congesUnite: 'ouvrables',
      congesMoisReference: 6,
      congesFractionnement: true,
    });
    await agent
      .put('/api/structure')
      .send({ ...STRUCTURE, congesUnite: 'ouvres', congesMoisReference: 1 })
      .expect(200);
    const paie = (await agent.get('/api/paies/2026-01').expect(200)).body as Paie;
    expect(paie.lignes[0]!.paie.conges).toMatchObject({ unite: 'ouvres' });
    expect(paie.lignes[0]!.paie.conges!.compteurs.enCours.acquis).toBe(208);
    await agent
      .put('/api/structure')
      .send({ ...STRUCTURE, congesMoisReference: 13 })
      .expect(400);
    // Les absences de tous motifs ne peuvent pas dépasser les heures du contrat.
    await agent
      .put(`/api/paies/2026-01/salaries/${salarieId}`)
      .send({
        primes: [],
        remboursements: [],
        heuresAbsence: 10_000,
        heuresMaladie: 10_000,
      })
      .expect(400);
  });
});
