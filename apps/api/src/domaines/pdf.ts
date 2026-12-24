import PDFDocument from 'pdfkit';
import {
  bornesPeriode,
  formaterHeures,
  formaterMontant,
  formaterTaux,
  libellePeriode,
} from '@openpayfit/paie';
import type { Centimes, DocumentBulletin, LigneBulletin } from '@openpayfit/paie';

/**
 * Rendu PDF du bulletin de paie, suivant la présentation réglementaire (SPEC-0003).
 * Le document est entièrement déterminé par le `DocumentBulletin` reçu.
 */

const MARGE = 34;
const LARGEUR = 595.28 - 2 * MARGE;
const DROITE = MARGE + LARGEUR;
const HAUTEUR_LIGNE = 12.5;
const ENCRE = '#111111';
const DISCRET = '#555555';
const FOND = '#ececec';
const FILET = '#8a8a8a';

/** Colonnes numériques, alignées à droite : [abscisse de fin, largeur]. */
const COL = {
  base: [DROITE - 216, 64],
  taux: [DROITE - 160, 50],
  salarie: [DROITE - 80, 74],
  employeur: [DROITE - 4, 72],
} as const;

type Colonne = keyof typeof COL;
type Doc = PDFKit.PDFDocument;

const dateFr = (iso: string) => iso.split('-').reverse().join('/');
const montant = (valeur: Centimes | null) => (valeur === null ? '' : formaterMontant(valeur));
const grouper = (valeur: string, tailles: number[]) => {
  const morceaux: string[] = [];
  let debut = 0;
  for (const taille of tailles) {
    morceaux.push(valeur.slice(debut, debut + taille));
    debut += taille;
  }
  return morceaux.filter(Boolean).join(' ');
};

class Page {
  y = MARGE;
  constructor(readonly doc: Doc) {}

  police(gras = false, taille = 8, couleur = ENCRE) {
    this.doc
      .font(gras ? 'Helvetica-Bold' : 'Helvetica')
      .fontSize(taille)
      .fillColor(couleur);
    return this;
  }

  nombre(colonne: Colonne, texte: string, y = this.y) {
    const [fin, largeur] = COL[colonne];
    this.doc.text(texte, fin - largeur, y + 3, {
      width: largeur,
      align: 'right',
      lineBreak: false,
    });
  }

  filet(y = this.y, epaisseur = 0.5) {
    this.doc.moveTo(MARGE, y).lineTo(DROITE, y).lineWidth(epaisseur).strokeColor(FILET).stroke();
  }

  bandeau(hauteur = HAUTEUR_LIGNE) {
    this.doc.rect(MARGE, this.y, LARGEUR, hauteur).fill(FOND);
  }

  /** Ligne de tableau : libellé à gauche, valeurs dans les colonnes numériques. */
  ligne(
    libelle: string,
    valeurs: Partial<Record<Colonne, string>>,
    options: { gras?: boolean; retrait?: number; fond?: boolean; taille?: number } = {},
  ) {
    if (options.fond) this.bandeau();
    this.police(options.gras, options.taille);
    this.doc.text(libelle, MARGE + 4 + (options.retrait ?? 0), this.y + 3, {
      width: 300,
      lineBreak: false,
      ellipsis: true,
    });
    for (const colonne of Object.keys(valeurs) as Colonne[])
      this.nombre(colonne, valeurs[colonne]!);
    this.y += HAUTEUR_LIGNE;
  }

  entetes(titre: string, colonnes: Partial<Record<Colonne, string>>) {
    this.bandeau(HAUTEUR_LIGNE + 2);
    this.police(true, 7.5);
    this.doc.text(titre.toUpperCase(), MARGE + 4, this.y + 4, { lineBreak: false });
    for (const colonne of Object.keys(colonnes) as Colonne[]) {
      this.nombre(colonne, colonnes[colonne]!, this.y + 1);
    }
    this.y += HAUTEUR_LIGNE + 2;
    this.filet();
  }
}

function cartouche(
  page: Page,
  x: number,
  largeur: number,
  titre: string,
  lignes: Array<[string, boolean?]>,
) {
  const { doc } = page;
  const hauteur = 96;
  doc.rect(x, page.y, largeur, hauteur).lineWidth(0.5).strokeColor(FILET).stroke();
  page.police(true, 6.5, DISCRET);
  doc.text(titre.toUpperCase(), x + 8, page.y + 7, { characterSpacing: 0.6 });
  let y = page.y + 20;
  for (const [texte, gras] of lignes) {
    page.police(gras, gras ? 10 : 8.5);
    doc.text(texte, x + 8, y, { width: largeur - 16, lineBreak: false, ellipsis: true });
    y += gras ? 14 : 11.5;
  }
}

function identite(page: Page, bulletin: DocumentBulletin) {
  const { doc } = page;
  const { employeur, salarie, paie } = bulletin;
  const { debut, fin } = bornesPeriode(bulletin.periode);

  page.police(true, 16);
  doc.text('BULLETIN DE PAIE', MARGE, page.y, { lineBreak: false });
  page.police(true, 10);
  doc.text(libellePeriode(bulletin.periode).toUpperCase(), MARGE, page.y + 1, {
    width: LARGEUR,
    align: 'right',
  });
  page.police(false, 8, DISCRET);
  doc.text(
    `Période du ${dateFr(debut)} au ${dateFr(fin)} — Paiement le ${dateFr(bulletin.datePaiement)}`,
    MARGE,
    page.y + 15,
    { width: LARGEUR, align: 'right' },
  );
  page.y += 34;

  const demi = (LARGEUR - 10) / 2;
  cartouche(page, MARGE, demi, 'Employeur', [
    [employeur.raisonSociale, true],
    [employeur.adresse],
    [`${employeur.codePostal} ${employeur.ville}`],
    [`SIRET : ${grouper(employeur.siret, [3, 3, 3, 5])}   —   Code APE : ${employeur.codeNaf}`],
    [`Convention collective : ${employeur.conventionCollective}`],
  ]);
  cartouche(page, MARGE + demi + 10, demi, 'Salarié', [
    [`${salarie.prenom} ${salarie.nom.toUpperCase()}`, true],
    [salarie.adresse],
    [`${salarie.codePostal} ${salarie.ville}`],
  ]);
  page.y += 104;

  const fiche: Array<[string, string]> = [
    ['Matricule', salarie.matricule],
    ['N° de sécurité sociale', grouper(salarie.numeroSecuriteSociale, [1, 2, 2, 2, 3, 3, 2])],
    ['Emploi', salarie.emploi],
    ['Classification', salarie.classification],
    ['Statut', salarie.statut === 'cadre' ? 'Cadre' : 'Non-cadre'],
    ['Contrat', salarie.contrat === 'cdi' ? 'CDI' : 'CDD'],
    ['Date d’entrée', dateFr(salarie.dateEntree)],
    ['Heures rémunérées', `${formaterHeures(paie.heuresRemunerees)} h`],
  ];
  const pas = LARGEUR / 4;
  fiche.forEach(([libelle, valeur], index) => {
    const x = MARGE + (index % 4) * pas;
    const y = page.y + Math.floor(index / 4) * 24;
    page.police(false, 6.5, DISCRET);
    doc.text(libelle.toUpperCase(), x, y, { characterSpacing: 0.4, lineBreak: false });
    page.police(true, 8.5);
    doc.text(valeur, x, y + 9, { width: pas - 8, lineBreak: false, ellipsis: true });
  });
  page.y += 54;
}

function remuneration(page: Page, bulletin: DocumentBulletin) {
  const { paie } = bulletin;
  page.entetes('Rémunération', { base: 'Nombre', taux: 'Taux', employeur: 'Montant' });
  for (const ligne of paie.remuneration) {
    page.ligne(ligne.libelle, {
      base: ligne.quantite === null ? '' : formaterHeures(ligne.quantite),
      taux:
        ligne.tauxHoraire === null ? '' : (ligne.tauxHoraire / 10_000).toFixed(4).replace('.', ','),
      employeur: montant(ligne.montant),
    });
  }
  page.filet();
  page.ligne(
    'MONTANT BRUT',
    { employeur: montant(paie.brut) },
    { gras: true, fond: true, taille: 9.5 },
  );
  page.y += 6;
}

function ligneCotisation(
  page: Page,
  ligne: LigneBulletin,
  options: { gras?: boolean; retrait?: number },
) {
  page.ligne(
    ligne.libelle,
    {
      base: montant(ligne.base),
      taux: ligne.tauxSalarial === null ? '' : formaterTaux(ligne.tauxSalarial),
      salarie: montant(ligne.montantSalarial),
      employeur: montant(ligne.montantPatronal),
    },
    options,
  );
}

function cotisations(page: Page, bulletin: DocumentBulletin) {
  const { paie } = bulletin;
  page.entetes('Cotisations et contributions sociales obligatoires', {
    base: 'Base',
    taux: 'Taux',
    salarie: 'Salarié',
    employeur: 'Employeur',
  });
  for (const rubrique of paie.rubriques) {
    const seule = rubrique.lignes.length === 1 && rubrique.lignes[0]!.libelle === rubrique.libelle;
    if (seule) {
      ligneCotisation(page, rubrique.lignes[0]!, {});
      continue;
    }
    page.ligne(rubrique.libelle, {}, { gras: true });
    for (const ligne of rubrique.lignes) ligneCotisation(page, ligne, { retrait: 10 });
  }
  page.filet();
  page.ligne(
    'TOTAL DES COTISATIONS ET CONTRIBUTIONS OBLIGATOIRES',
    { salarie: montant(paie.totalSalarial), employeur: montant(paie.totalPatronal) },
    { gras: true, fond: true },
  );
  page.ligne(
    'EXONÉRATIONS ET ALLÈGEMENTS DE COTISATIONS',
    {
      // La réduction salariale sur les heures majorées figure après les cotisations (BOSS, § 400).
      salarie: paie.heuresMajorees?.reductionSalariale
        ? montant(-paie.heuresMajorees.reductionSalariale)
        : '',
      employeur: montant(-paie.allegements),
    },
    { gras: true },
  );
  page.y += 6;
}

function nets(page: Page, bulletin: DocumentBulletin) {
  const { doc } = page;
  const { paie } = bulletin;

  page.filet();
  page.ligne('MONTANT NET SOCIAL', { salarie: montant(paie.netSocial) }, { gras: true });
  if (paie.remboursements.length > 0) {
    page.ligne('REMBOURSEMENTS ET DÉDUCTIONS DIVERSES', {}, { gras: true });
    for (const ligne of paie.remboursements) {
      page.ligne(ligne.libelle, { salarie: montant(ligne.montant) }, { retrait: 10 });
    }
  }
  page.filet();
  page.ligne(
    'MONTANT NET À PAYER AVANT IMPÔT SUR LE REVENU',
    { salarie: montant(paie.netAvantImpot) },
    { gras: true, fond: true },
  );
  page.y += 6;

  page.entetes('Impôt sur le revenu', {
    base: 'Base',
    taux: 'Taux',
    salarie: 'Salarié',
    employeur: 'Cumul annuel',
  });
  page.ligne('Montant net imposable', {
    salarie: montant(paie.netImposable),
    employeur: montant(paie.cumuls.netImposable),
  });
  page.ligne('Montant net des HC/HS/RTT exonérées', {
    salarie: montant(paie.heuresMajorees?.netExonere ?? 0),
    employeur: montant(paie.cumuls.netExonere ?? 0),
  });
  page.ligne(
    `Impôt sur le revenu prélevé à la source (taux ${paie.impot.personnalise ? 'personnalisé' : 'non personnalisé'})`,
    {
      base: montant(paie.impot.base),
      taux: formaterTaux(paie.impot.taux),
      salarie: montant(paie.impot.montant),
      employeur: montant(paie.cumuls.impot),
    },
  );
  page.y += 8;

  const hauteur = 30;
  doc.rect(MARGE, page.y, LARGEUR, hauteur).fill(FOND);
  doc.rect(MARGE, page.y, LARGEUR, hauteur).lineWidth(1).strokeColor(ENCRE).stroke();
  page.police(true, 11);
  doc.text('MONTANT NET À PAYER (en euros)', MARGE + 10, page.y + 10, { lineBreak: false });
  page.police(true, 15);
  doc.text(formaterMontant(paie.netAPayer), MARGE, page.y + 8, {
    width: LARGEUR - 10,
    align: 'right',
  });
  page.y += hauteur + 10;

  page.ligne(
    'TOTAL VERSÉ PAR L’EMPLOYEUR',
    { employeur: montant(paie.totalVerseEmployeur) },
    { gras: true },
  );
  page.ligne('Cumul annuel du montant brut', { employeur: montant(paie.cumuls.brut) });
  if (paie.conges) {
    const { reliquat, precedente, enCours } = paie.conges.compteurs;
    const jours = (centiemes: number) => String(centiemes / 100).replace('.', ',');
    const aPrendre = reliquat + Math.max(0, precedente.acquis - precedente.pris);
    page.y += 6;
    page.police(false, 7.5, DISCRET);
    page.doc.text(
      `Congés payés, en jours ${paie.conges.unite === 'ouvres' ? 'ouvrés' : 'ouvrables'} — acquis à prendre : ${jours(aPrendre)} · ` +
        `en cours d’acquisition : ${jours(enCours.acquis)} · ` +
        `pris par anticipation : ${jours(enCours.pris)}`,
      MARGE + 4,
      page.y,
      { lineBreak: false },
    );
  }
}

function mentions(page: Page, projet: boolean) {
  const { doc } = page;
  const y = 841.89 - MARGE - 30;
  page.filet(y - 6);
  page.police(false, 7, DISCRET);
  doc.text(
    'Dans votre intérêt et pour vous aider à faire valoir vos droits, conservez ce bulletin de paie sans limitation de durée. ' +
      'Pour la définition des termes employés, consultez la rubrique consacrée au bulletin de paie sur www.service-public.fr.',
    MARGE,
    y,
    { width: LARGEUR, align: 'center' },
  );
  if (projet) {
    doc.save();
    doc.rotate(-35, { origin: [297, 420] });
    doc.font('Helvetica-Bold').fontSize(110).fillColor('#000000').opacity(0.07);
    doc.text('PROJET', 0, 370, { width: 595, align: 'center' });
    doc.restore();
  }
}

export function genererPdf(bulletins: DocumentBulletin[], options: { projet?: boolean } = {}): Doc {
  const premier = bulletins[0]!;
  const doc = new PDFDocument({
    size: 'A4',
    margin: MARGE,
    autoFirstPage: false,
    info: {
      Title: `Bulletin de paie — ${libellePeriode(premier.periode)}`,
      Author: premier.employeur.raisonSociale,
      Subject: 'Bulletin de paie',
      Creator: 'OpenPayFit',
      // Dates fixées par la période : le document est reproductible à l'octet près.
      CreationDate: new Date(`${premier.datePaiement}T12:00:00Z`),
      ModDate: new Date(`${premier.datePaiement}T12:00:00Z`),
    },
  });
  for (const bulletin of bulletins) {
    doc.addPage();
    const page = new Page(doc);
    identite(page, bulletin);
    remuneration(page, bulletin);
    cotisations(page, bulletin);
    nets(page, bulletin);
    mentions(page, options.projet ?? false);
  }
  doc.end();
  return doc;
}
