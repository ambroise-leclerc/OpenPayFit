import zlib from 'node:zlib';
import { calculerPaie, CUMULS_VIDES } from '@openpayfit/paie';
import type { DocumentBulletin, EntreePaie } from '@openpayfit/paie';
import { describe, expect, it } from 'vitest';
import { genererPdf } from './pdf';

/** Caractères de Windows-1252 qui diffèrent de Latin-1 et servent dans le bulletin. */
const CP1252: Record<number, string> = { 0x80: '€', 0x85: '…', 0x92: '’', 0x96: '–', 0x97: '—' };

interface Fragment {
  y: number;
  texte: string;
}

function tampon(doc: PDFKit.PDFDocument): Promise<Buffer> {
  return new Promise((resolve) => {
    const morceaux: Buffer[] = [];
    doc.on('data', (morceau: Buffer) => morceaux.push(morceau));
    doc.on('end', () => resolve(Buffer.concat(morceaux)));
  });
}

/**
 * Relit le texte d'un PDF produit par pdfkit avec ses polices standard : chaque
 * bloc « BT … ET » porte une position (opérateur Tm) et des chaînes hexadécimales.
 * Les fragments sont rendus de haut en bas, comme les lit une personne.
 */
function lireTexte(pdf: Buffer): Fragment[] {
  const brut = pdf.toString('latin1');
  const fragments: Fragment[] = [];
  for (const flux of brut.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)) {
    let contenu: string;
    try {
      contenu = zlib.inflateSync(Buffer.from(flux[1]!, 'latin1')).toString('latin1');
    } catch {
      continue; // flux non compressé (métadonnées) : pas de texte de page
    }
    for (const bloc of contenu.matchAll(/BT([\s\S]*?)ET/g)) {
      const position = /1 0 0 1 [\d.-]+ ([\d.-]+) Tm/.exec(bloc[1]!);
      if (!position) continue;
      let texte = '';
      for (const hexa of bloc[1]!.matchAll(/<([0-9a-f]+)>/g)) {
        for (const octet of Buffer.from(hexa[1]!, 'hex')) {
          texte += CP1252[octet] ?? String.fromCharCode(octet);
        }
      }
      fragments.push({ y: Number(position[1]), texte });
    }
  }
  return fragments.sort((a, b) => b.y - a.y);
}

function bulletin(entree: Partial<EntreePaie> = {}): DocumentBulletin {
  const paie = calculerPaie({
    periode: '2026-10',
    employeur: {
      effectif: 'moins_11',
      tauxAtmp: 1_200,
      assujettiTaxeApprentissage: true,
      tauxVersementMobilite: 0,
    },
    statut: 'non_cadre',
    heuresMensuelles: 15_167,
    salaireBase: 230_000,
    primes: [],
    heuresAbsence: 0,
    remboursements: [{ libelle: 'Transport', montant: 4_000 }],
    complementaireSante: null,
    tauxImpot: 3_500,
    cumulsAnterieurs: CUMULS_VIDES,
    ...entree,
  });
  return {
    periode: '2026-10',
    datePaiement: '2026-10-30',
    employeur: {
      raisonSociale: 'Association Les Jardins Partagés',
      adresse: '12 rue des Lilas',
      codePostal: '69003',
      ville: 'Lyon',
      siret: '73282932000074',
      codeNaf: '9499Z',
      conventionCollective: 'ÉCLAT (animation) — IDCC 1518',
    },
    salarie: {
      prenom: 'Camille',
      nom: 'Martin',
      adresse: '5 avenue Jean Jaurès',
      codePostal: '69007',
      ville: 'Lyon',
      numeroSecuriteSociale: '285056912345688',
      matricule: '0001',
      emploi: 'Animatrice',
      classification: 'Groupe C',
      statut: 'non_cadre',
      contrat: 'cdi',
      dateEntree: '2025-09-01',
    },
    paie,
  };
}

describe('rendu PDF du bulletin', () => {
  it('BUL-MEN-001 : les blocs se suivent de haut en bas dans l’ordre du modèle réglementaire', async () => {
    const fragments = lireTexte(await tampon(genererPdf([bulletin()])));
    const hauteur = (libelle: string) => {
      const fragment = fragments.find((f) => f.texte.startsWith(libelle));
      expect(fragment, `« ${libelle} » est absent du bulletin`).toBeDefined();
      return fragment!.y;
    };
    const ordre = [
      'MONTANT BRUT',
      'TOTAL DES COTISATIONS ET CONTRIBUTIONS OBLIGATOIRES',
      'EXONÉRATIONS ET ALLÈGEMENTS DE COTISATIONS',
      'MONTANT NET SOCIAL',
      'REMBOURSEMENTS ET DÉDUCTIONS DIVERSES',
      'MONTANT NET À PAYER AVANT IMPÔT SUR LE REVENU',
      'Montant net imposable',
      'Montant net des HC/HS/RTT exonérées',
      'Impôt sur le revenu prélevé à la source',
      'MONTANT NET À PAYER (en euros)',
      'TOTAL VERSÉ PAR L’EMPLOYEUR',
    ].map(hauteur);
    // Ordonnées PDF : l'origine est en bas de page, donc elles décroissent en descendant.
    expect(ordre).toEqual([...ordre].sort((a, b) => b - a));
    expect(new Set(ordre).size).toBe(ordre.length);
  });

  it('BUL-MEN-002 : le pied de page invite à conserver le bulletin et renvoie à service-public.fr', async () => {
    const fragments = lireTexte(await tampon(genererPdf([bulletin()])));
    const texte = fragments.map((f) => f.texte).join(' ');
    expect(texte).toMatch(/conservez ce bulletin de paie\s+sans limitation de durée/);
    expect(texte).toContain('www.service-public.fr');
    const pied = fragments.find((f) => f.texte.includes('conservez ce bulletin'))!;
    const dernierMontant = fragments.find((f) => f.texte.startsWith('TOTAL VERSÉ PAR'))!;
    expect(pied.y).toBeLessThan(dernierMontant.y);
  });

  it('BUL-MEN-003 : les heures supplémentaires apparaissent avec leur réduction salariale et leur montant net exonéré', async () => {
    const document = bulletin({ heuresMajorees: [{ heures: 800, majoration: 25_000 }] });
    const fragments = lireTexte(await tampon(genererPdf([document])));
    const surLaLigne = (libelle: string) => {
      const y = fragments.find((f) => f.texte.startsWith(libelle))!.y;
      return fragments.filter((f) => Math.abs(f.y - y) < 1).map((f) => f.texte);
    };
    // 2 300 € pour 151,67 h : 8 h à 25 % = 151,65 € ; réduction de 11,31 % = 17,15 €.
    expect(surLaLigne('Heures supplémentaires majorées à 25 %')).toContain('151,65');
    expect(surLaLigne('EXONÉRATIONS ET ALLÈGEMENTS DE COTISATIONS')).toContain('-17,15');
    // Net exonéré : 151,65 € moins la CSG déductible de 6,80 % sur 98,25 % = 10,13 €.
    expect(surLaLigne('Montant net des HC/HS/RTT exonérées')).toContain('141,52');
    expect(surLaLigne('CSG/CRDS sur heures supplémentaires')).toContain('9,70');
  });

  it('BUL-MEN-004 : un congé figure avec ses dates et son indemnité, et le bulletin rappelle les compteurs', async () => {
    const document = bulletin({
      periode: '2026-10',
      conges: [{ debut: '2026-10-19', fin: '2026-10-24', jours: 600 }],
      congesAnterieurs: {
        reliquat: 0,
        precedente: { acquis: 3_000, pris: 1_200, brut: 0 },
        enCours: { acquis: 1_000, pris: 0, brut: 0 },
      },
    });
    const fragments = lireTexte(await tampon(genererPdf([document])));
    const surLaLigne = (libelle: string) => {
      const y = fragments.find((f) => f.texte.startsWith(libelle))!.y;
      return fragments.filter((f) => Math.abs(f.y - y) < 1).map((f) => f.texte);
    };
    // 2 300 € × 6 / 26 = 530,77 €
    expect(surLaLigne('Absence pour congés payés du 19/10 au 24/10 (6 j)')).toContain('-530,77');
    expect(surLaLigne('Indemnité de congés payés du 19/10 au 24/10')).toContain('530,77');
    const compteurs = fragments.find((f) =>
      f.texte.startsWith('Congés payés, en jours ouvrables'),
    )!;
    expect(compteurs.texte).toContain('acquis à prendre : 12');
    expect(compteurs.texte).toContain('en cours d’acquisition : 12,5');
  });
});
