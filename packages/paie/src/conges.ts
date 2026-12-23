import type { Bareme } from './baremes/types';
import { arrondir, proratiser } from './montants';
import type { Centimes } from './montants';
import { decomposerPeriode } from './periode';
import type { Periode } from './periode';

/**
 * Congés payés : acquisition, prise et indemnité (SPEC-0006).
 * Les jours sont des jours ouvrables, comptés en centièmes (2,5 jours = 250).
 */
export type CentiJours = number;

/** Compteur d'une période de référence (du 1er juin au 31 mai). */
export interface CompteurConges {
  acquis: CentiJours;
  pris: CentiJours;
  /** Rémunération brute de la période : assiette de la règle du dixième. */
  brut: Centimes;
}

export interface Conges {
  /** Jours des périodes plus anciennes, reportés ; pris en premier, indemnisés au maintien. */
  reliquat: CentiJours;
  /** Période de référence close : les congés acquis, à prendre. */
  precedente: CompteurConges;
  /** Période de référence en cours : les congés en cours d'acquisition. */
  enCours: CompteurConges;
}

export const CONGES_VIDES: Conges = {
  reliquat: 0,
  precedente: { acquis: 0, pris: 0, brut: 0 },
  enCours: { acquis: 0, pris: 0, brut: 0 },
};

/** Congé pris sur le mois : ses dates figurent sur le bulletin (C. trav. R. 3243-1). */
export interface PriseConges {
  /** Premier et dernier jour du congé, « AAAA-MM-JJ ». */
  debut: string;
  fin: string;
  /** Jours ouvrables décomptés. */
  jours: CentiJours;
}

export interface IndemniteConges {
  prise: PriseConges;
  /** Retenue pour absence, égale à l'indemnité calculée au maintien du salaire. */
  maintien: Centimes;
  /** Indemnité calculée au dixième de la rémunération de référence. */
  dixieme: Centimes;
  /** Indemnité versée : la plus favorable des deux. */
  montant: Centimes;
}

const solde = (compteur: CompteurConges) => Math.max(0, compteur.acquis - compteur.pris);

/**
 * Au 1er jour de la période de référence, les congés en cours d'acquisition deviennent
 * les congés acquis ; le nombre de jours est arrondi à l'entier supérieur (C. trav. L. 3141-7).
 */
export function ouvrirPeriode(bareme: Bareme, periode: Periode, conges: Conges): Conges {
  if (decomposerPeriode(periode).mois !== bareme.conges.moisDebutReference) return conges;
  return {
    reliquat: conges.reliquat + solde(conges.precedente),
    precedente: {
      ...conges.enCours,
      acquis: Math.ceil(conges.enCours.acquis / 100) * 100,
      pris: 0,
    },
    enCours: { acquis: 0, pris: 0, brut: 0 },
  };
}

/**
 * Indemnise les congés pris sur le mois. Les jours s'imputent sur le reliquat, puis sur
 * les congés acquis, puis par anticipation sur ceux en cours d'acquisition.
 */
export function indemniserConges(
  bareme: Bareme,
  salaireBase: Centimes,
  conges: Conges,
  prises: PriseConges[],
): { conges: Conges; indemnites: IndemniteConges[]; depassement: CentiJours } {
  const apres: Conges = {
    reliquat: conges.reliquat,
    precedente: { ...conges.precedente },
    enCours: { ...conges.enCours },
  };
  let depassement = 0;
  const indemnites = prises.map((prise) => {
    const maintien = arrondir(
      (salaireBase * prise.jours) / (bareme.conges.joursOuvrablesParMois * 100),
    );
    let restant = prise.jours;
    let dixieme = 0;
    const surReliquat = Math.min(restant, apres.reliquat);
    apres.reliquat -= surReliquat;
    restant -= surReliquat;
    // Le reliquat n'a plus de rémunération de référence connue : il suit le maintien.
    dixieme += proratiser(maintien, surReliquat, prise.jours);
    for (const compteur of [apres.precedente, apres.enCours]) {
      // Le dernier compteur absorbe un éventuel dépassement, signalé à l'utilisateur.
      const jours = compteur === apres.enCours ? restant : Math.min(restant, solde(compteur));
      if (jours <= 0) continue;
      if (compteur === apres.enCours) depassement += Math.max(0, jours - solde(compteur));
      const reference = arrondir((compteur.brut * bareme.conges.dixieme) / 100_000);
      dixieme += compteur.acquis > 0 ? proratiser(reference, jours, compteur.acquis) : 0;
      compteur.pris += jours;
      restant -= jours;
    }
    return { prise, maintien, dixieme, montant: Math.max(maintien, dixieme) };
  });
  return { conges: apres, indemnites, depassement };
}

/** En fin de mois : la période en cours gagne ses jours et sa rémunération de référence. */
export function acquerirConges(
  bareme: Bareme,
  conges: Conges,
  brut: Centimes,
  moisTravaille: boolean,
): Conges {
  const { acquisitionMensuelle, plafondAnnuel } = bareme.conges;
  return {
    ...conges,
    enCours: {
      ...conges.enCours,
      acquis: Math.min(
        plafondAnnuel,
        conges.enCours.acquis + (moisTravaille ? acquisitionMensuelle : 0),
      ),
      brut: conges.enCours.brut + brut,
    },
  };
}
