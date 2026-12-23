import { BAREME_2026_12 } from './2026';
import type { Bareme } from './types';

const BOSS = 'https://boss.gouv.fr/portail/accueil';

/**
 * Barème applicable aux périodes d'emploi à compter du 1er janvier 2027, tel que connu le
 * 23 décembre 2026 (SPEC-0002, annexe « Barème 2027 »).
 *
 * Publié et repris ici : plafond de la sécurité sociale (arrêté du 18 novembre 2026),
 * taux Agirc-Arrco et Apec inchangés (circulaire 2026-4-SG-DRJ), nouveau calcul du montant
 * net social (décret n° 2026-1129). Le Smic reste celui du 1er décembre 2026 et la grille du
 * taux neutre celle du 1er mai 2026, faute de texte nouveau.
 *
 * Non publié à cette date, donc reconduit de 2026 : taux des cotisations recouvrées par
 * l'Urssaf et paramètres de la réduction générale, Smic de référence compris.
 */
export const BAREME_2027_01: Bareme = {
  ...BAREME_2026_12,
  id: '2027-01',
  debut: '2027-01',
  sources: [
    `${BOSS}/actualites.html?displayTab=actualites-reglementaires`,
    'https://www.agirc-arrco.fr/storage/CirculaireAgircArrco2026-4sg-drj.pdf',
    'https://entreprendre.service-public.gouv.fr/actualites/A19192',
    `${BOSS}/bulletin-de-paie/montant-net-social.html`,
  ],
  provisoire:
    'Barème 2027 provisoire : les taux Urssaf et les paramètres de la réduction générale ' +
    'pour 2027 n’étaient pas publiés le 23 décembre 2026 ; ceux de 2026 sont reconduits.',
  plafondMensuel: 407_500,
  netSocialAvecProtectionComplementaire: true,
};
