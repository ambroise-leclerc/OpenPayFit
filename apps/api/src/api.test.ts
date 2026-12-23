import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { creerApp } from './app';
import { ouvrirBase } from './bd/base';
import type { Paie, Salarie, Structure } from './contrats';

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
  tauxVersementMobilite: 0,
  complementaireSante: null,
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
};

type Agent = ReturnType<typeof request.agent>;

let app: ReturnType<typeof creerApp>;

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
  app = creerApp({ bd: ouvrirBase(':memory:') });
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
