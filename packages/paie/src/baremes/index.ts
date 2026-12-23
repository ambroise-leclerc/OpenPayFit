import { ErreurPaie } from '../erreurs';
import type { Periode } from '../periode';
import { BAREME_2026_01, BAREME_2026_05, BAREME_2026_06, BAREME_2026_12 } from './2026';
import { BAREME_2027_01 } from './2027';
import type { Bareme } from './types';

/** Barèmes connus, du plus ancien au plus récent. */
export const BAREMES: readonly Bareme[] = [
  BAREME_2026_01,
  BAREME_2026_05,
  BAREME_2026_06,
  BAREME_2026_12,
  BAREME_2027_01,
];

/** Barème en vigueur pour une période : le plus récent dont le début ne lui est pas postérieur. */
export function baremePour(periode: Periode): Bareme {
  const bareme = BAREMES.findLast((candidat) => candidat.debut <= periode);
  if (!bareme) {
    throw new ErreurPaie(
      `Aucun barème pour ${periode} : OpenPayFit calcule les paies à partir de ${BAREMES[0]!.debut}.`,
    );
  }
  return bareme;
}
