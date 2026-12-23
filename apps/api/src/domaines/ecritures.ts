import { bornesPeriode, libellePeriode } from '@openpayfit/paie';
import type { Centimes, DocumentBulletin, Periode } from '@openpayfit/paie';

/**
 * Écriture comptable de la paie du mois, présentée dans les dix-huit colonnes du
 * fichier des écritures comptables (LPF, art. A. 47 A-1) : ce format texte est celui
 * que les logiciels de comptabilité savent relire (SPEC-0004, PAIE-ECR-001).
 */

/** Plan de comptes par défaut, tiré du plan comptable général. */
export const COMPTES = {
  salaires: ['641100', 'Salaires et appointements'],
  chargesUrssaf: ['645100', 'Cotisations à l’Urssaf'],
  chargesMutuelle: ['645200', 'Cotisations aux mutuelles et à la prévoyance'],
  chargesRetraite: ['645300', 'Cotisations aux caisses de retraite'],
  versementMobilite: ['633100', 'Versement mobilité'],
  formation: ['633300', 'Contribution à la formation professionnelle'],
  taxeApprentissage: ['633500', 'Taxe d’apprentissage'],
  frais: ['625100', 'Remboursements de frais au personnel'],
  personnel: ['421000', 'Personnel – rémunérations dues'],
  urssaf: ['431000', 'Urssaf'],
  mutuelle: ['437200', 'Mutuelle et prévoyance'],
  retraite: ['437300', 'Caisses de retraite complémentaire'],
  impot: ['442100', 'Prélèvement à la source'],
} as const;

type Compte = keyof typeof COMPTES;

/** Organisme créancier et compte de charge patronale, par code de cotisation. */
const VENTILATION: Record<string, { dette: Compte; charge: Compte }> = {
  complementaire_sante: { dette: 'mutuelle', charge: 'chargesMutuelle' },
  prevoyance_cadre: { dette: 'mutuelle', charge: 'chargesMutuelle' },
  retraite_t1: { dette: 'retraite', charge: 'chargesRetraite' },
  retraite_t2: { dette: 'retraite', charge: 'chargesRetraite' },
  ceg_t1: { dette: 'retraite', charge: 'chargesRetraite' },
  ceg_t2: { dette: 'retraite', charge: 'chargesRetraite' },
  cet_t1: { dette: 'retraite', charge: 'chargesRetraite' },
  cet_t2: { dette: 'retraite', charge: 'chargesRetraite' },
  apec: { dette: 'retraite', charge: 'chargesRetraite' },
  versement_mobilite: { dette: 'urssaf', charge: 'versementMobilite' },
  formation: { dette: 'urssaf', charge: 'formation' },
  taxe_apprentissage: { dette: 'urssaf', charge: 'taxeApprentissage' },
};
/** Tout le reste est recouvré par l'Urssaf, réduction générale comprise. */
const URSSAF = { dette: 'urssaf', charge: 'chargesUrssaf' } as const;

export interface LigneEcriture {
  compte: string;
  libelle: string;
  debit: Centimes;
  credit: Centimes;
}

/** Une écriture équilibrée pour l'ensemble des bulletins du mois. */
export function ecritureDePaie(documents: DocumentBulletin[]): LigneEcriture[] {
  const soldes = new Map<Compte, number>();
  // Convention : positif au débit, négatif au crédit.
  const porter = (compte: Compte, montant: number) =>
    soldes.set(compte, (soldes.get(compte) ?? 0) + montant);

  for (const { paie } of documents) {
    porter('salaires', paie.brut);
    porter('personnel', -paie.netAPayer);
    porter('impot', -paie.impot.montant);
    for (const remboursement of paie.remboursements) porter('frais', remboursement.montant);
    for (const cotisation of paie.cotisations) {
      const { dette, charge } = VENTILATION[cotisation.code] ?? URSSAF;
      porter(charge, cotisation.montantPatronal);
      porter(dette, -(cotisation.montantSalarial + cotisation.montantPatronal));
    }
  }

  return (Object.keys(COMPTES) as Compte[])
    .filter((compte) => (soldes.get(compte) ?? 0) !== 0)
    .map((compte) => {
      const solde = soldes.get(compte)!;
      const [numero, libelle] = COMPTES[compte];
      return { compte: numero, libelle, debit: Math.max(0, solde), credit: Math.max(0, -solde) };
    });
}

const COLONNES = [
  'JournalCode',
  'JournalLib',
  'EcritureNum',
  'EcritureDate',
  'CompteNum',
  'CompteLib',
  'CompAuxNum',
  'CompAuxLib',
  'PieceRef',
  'PieceDate',
  'EcritureLib',
  'Debit',
  'Credit',
  'EcritureLet',
  'DateLet',
  'ValidDate',
  'Montantdevise',
  'Idevise',
];

const jour = (iso: string) => iso.slice(0, 10).replace(/-/g, '');
const decimal = (centimes: Centimes) =>
  `${Math.floor(centimes / 100)},${String(centimes % 100).padStart(2, '0')}`;

export function genererEcritures(
  periode: Periode,
  valideeLe: string,
  documents: DocumentBulletin[],
): string {
  const date = jour(bornesPeriode(periode).fin);
  const piece = `PAIE-${periode}`;
  const lignes = ecritureDePaie(documents).map((ligne) =>
    [
      'PAI',
      'Journal de paie',
      piece,
      date,
      ligne.compte,
      ligne.libelle,
      '',
      '',
      piece,
      date,
      `Paie ${libellePeriode(periode)}`,
      decimal(ligne.debit),
      decimal(ligne.credit),
      '',
      '',
      jour(valideeLe),
      '',
      '',
    ].join('\t'),
  );
  return [COLONNES.join('\t'), ...lignes].join('\r\n') + '\r\n';
}
