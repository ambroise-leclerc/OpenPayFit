import type { Bareme } from './baremes/types';
import { appliquerTaux, arrondir, proratiser } from './montants';
import type { Centimes, CentiHeures } from './montants';
import { decomposerPeriode } from './periode';
import type { Periode } from './periode';

/**
 * Congés payés : acquisition, prise, indemnité et solde de fin de contrat (SPEC-0006).
 * Les jours sont comptés en centièmes (2,5 jours = 250), dans l'unité de la structure.
 */
export type CentiJours = number;

/** Règles de décompte propres à la structure ; à défaut, celles du code du travail. */
export interface ReglesConges {
  /** Jours ouvrables (du lundi au samedi) ou jours ouvrés (du lundi au vendredi). */
  unite: 'ouvrables' | 'ouvres';
  /** Mois où s'ouvre la période de référence : 6 à défaut d'accord (C. trav. R. 3141-4). */
  moisDebutReference: number;
  /** Faux si les salariés ont renoncé aux jours de fractionnement ou si un accord les écarte. */
  fractionnement: boolean;
}

export const REGLES_LEGALES: ReglesConges = {
  unite: 'ouvrables',
  moisDebutReference: 6,
  fractionnement: true,
};

/** Compteur d'une période de référence. */
export interface CompteurConges {
  acquis: CentiJours;
  pris: CentiJours;
  /** Rémunération brute de la période : assiette de la règle du dixième. */
  brut: Centimes;
  /** Part des jours acquis pendant des arrêts maladie, plafonnée sur la période. */
  acquisMaladie?: CentiJours;
}

export interface Conges {
  /** Jours des périodes plus anciennes et jours de fractionnement ; pris en premier, indemnisés au maintien. */
  reliquat: CentiJours;
  /** Période de référence close : les congés acquis, à prendre. */
  precedente: CompteurConges;
  /** Période de référence en cours : les congés en cours d'acquisition. */
  enCours: CompteurConges;
  /** Rémunération brute versée depuis l'embauche, pour les indemnités de fin de contrat à durée déterminée. */
  brutContrat?: Centimes;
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
  /** Jours décomptés, dans l'unité de la structure. */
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

/** Solde versé au départ du salarié (PAIE-CPA-010 à 012). */
export interface SoldeFinContrat {
  /** Jours restant dus, arrondis au jour supérieur pour la période en cours. */
  jours: CentiJours;
  /** Indemnité compensatrice de congés payés. */
  indemniteCompensatrice: Centimes;
  /** Indemnité de fin de contrat à durée déterminée ; 0 si elle n'est pas due. */
  indemniteFinContrat: Centimes;
}

const solde = (compteur: CompteurConges) => Math.max(0, compteur.acquis - compteur.pris);
const jourSuperieur = (jours: CentiJours) => Math.ceil(jours / 100) * 100;
const dixiemeDe = (bareme: Bareme, brut: Centimes) => appliquerTaux(brut, bareme.conges.dixieme);
const valeurAuMaintien = (bareme: Bareme, regles: ReglesConges, base: Centimes, jours: number) =>
  arrondir((base * jours) / bareme.conges[regles.unite].joursParMois);

/**
 * En début de mois : bascule de la période de référence, puis jours de fractionnement.
 * Renvoie aussi ce qui s'est passé, pour en avertir l'utilisateur.
 */
export function ouvrirPeriode(
  bareme: Bareme,
  regles: ReglesConges,
  periode: Periode,
  conges: Conges,
): { conges: Conges; reportes: CentiJours; fractionnement: CentiJours } {
  const { mois } = decomposerPeriode(periode);
  let ouverts = conges;
  let reportes = 0;
  if (mois === regles.moisDebutReference) {
    // Les congés en cours d'acquisition deviennent acquis, arrondis au jour supérieur (L. 3141-7).
    reportes = solde(conges.precedente);
    ouverts = {
      ...conges,
      reliquat: conges.reliquat + reportes,
      precedente: { ...conges.enCours, acquis: jourSuperieur(conges.enCours.acquis), pris: 0 },
      enCours: { acquis: 0, pris: 0, brut: 0 },
    };
  }
  let fractionnement = 0;
  const regle = bareme.conges.fractionnement;
  if (regles.fractionnement && mois === regle.moisAttribution) {
    // Jours du congé principal non pris à la fin de la période légale de prise (L. 3141-23).
    const unite = bareme.conges[regles.unite];
    const restants = Math.max(
      0,
      Math.min(ouverts.precedente.acquis, unite.congePrincipal) - ouverts.precedente.pris,
    );
    fractionnement = unite.fractionnement.find((seuil) => restants >= seuil.aPartirDe)?.jours ?? 0;
    ouverts = { ...ouverts, reliquat: ouverts.reliquat + fractionnement };
  }
  return { conges: ouverts, reportes, fractionnement };
}

/**
 * Indemnise les congés pris sur le mois. Les jours s'imputent sur le reliquat, puis sur
 * les congés acquis, puis par anticipation sur ceux en cours d'acquisition.
 */
export function indemniserConges(
  bareme: Bareme,
  regles: ReglesConges,
  salaireBase: Centimes,
  conges: Conges,
  prises: PriseConges[],
): { conges: Conges; indemnites: IndemniteConges[]; depassement: CentiJours } {
  const apres: Conges = {
    ...conges,
    precedente: { ...conges.precedente },
    enCours: { ...conges.enCours },
  };
  let depassement = 0;
  const indemnites = prises.map((prise) => {
    const maintien = valeurAuMaintien(bareme, regles, salaireBase, prise.jours);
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
      dixieme +=
        compteur.acquis > 0
          ? proratiser(dixiemeDe(bareme, compteur.brut), jours, compteur.acquis)
          : 0;
      compteur.pris += jours;
      restant -= jours;
    }
    return { prise, maintien, dixieme, montant: Math.max(maintien, dixieme) };
  });
  return { conges: apres, indemnites, depassement };
}

/** Ce que le mois apporte aux droits à congés. */
export interface MoisDeConges {
  heuresContrat: CentiHeures;
  /** Arrêt pour maladie ou accident non professionnels. */
  heuresMaladie: CentiHeures;
  /** Vrai si le mois ne compte que des heures d'absence non assimilée. */
  sansTravail: boolean;
  /** Rémunération du mois entrant dans l'assiette du dixième. */
  brut: Centimes;
  /** Salaire retenu pour l'arrêt maladie, à reconstituer en partie dans l'assiette. */
  retenueMaladie: Centimes;
  /** Salaire retenu pour les absences assimilées à du travail, à reconstituer en totalité. */
  retenueAssimilee: Centimes;
  /** Rémunération brute du mois, pour le suivi du contrat. */
  brutContrat: Centimes;
}

/**
 * En fin de mois : la période en cours gagne ses jours et sa rémunération de référence.
 * Les heures d'arrêt maladie acquièrent à un rythme réduit, dans la limite d'un plafond
 * par période (C. trav. L. 3141-5-1).
 */
export function acquerirConges(
  bareme: Bareme,
  regles: ReglesConges,
  conges: Conges,
  mois: MoisDeConges,
): Conges {
  const unite = bareme.conges[regles.unite];
  const dejaMaladie = conges.enCours.acquisMaladie ?? 0;
  let travail = 0;
  let maladie = 0;
  if (!mois.sansTravail) {
    const part = mois.heuresMaladie / mois.heuresContrat;
    travail = Math.round(unite.acquisitionMensuelle * (1 - part));
    maladie = Math.min(
      Math.round(unite.acquisitionMaladie * part),
      Math.max(0, unite.plafondMaladie - dejaMaladie),
    );
  }
  const acquis = Math.min(unite.plafondAnnuel, conges.enCours.acquis + travail + maladie);
  return {
    ...conges,
    enCours: {
      ...conges.enCours,
      acquis,
      brut:
        conges.enCours.brut +
        mois.brut +
        mois.retenueAssimilee +
        appliquerTaux(mois.retenueMaladie, bareme.conges.reconstitutionMaladie),
      ...(dejaMaladie + maladie > 0 && { acquisMaladie: dejaMaladie + maladie }),
    },
    brutContrat: (conges.brutContrat ?? 0) + mois.brutContrat,
  };
}

/**
 * Au départ du salarié : indemnité compensatrice des congés restant dus, au plus favorable
 * du maintien et du dixième (C. trav. L. 3141-28) ; pour un contrat à durée déterminée,
 * indemnité de fin de contrat et plancher du dixième de la rémunération totale
 * (L. 1243-8, L. 1242-16).
 */
export function solderConges(
  bareme: Bareme,
  regles: ReglesConges,
  salaireBase: Centimes,
  conges: Conges,
  contrat: { cdd: boolean; indemniteFinContrat: boolean },
): { conges: Conges; solde: SoldeFinContrat } {
  const enCoursAcquis = jourSuperieur(conges.enCours.acquis);
  const restants = {
    reliquat: conges.reliquat,
    precedente: solde(conges.precedente),
    enCours: Math.max(0, enCoursAcquis - conges.enCours.pris),
  };
  const jours = restants.reliquat + restants.precedente + restants.enCours;
  const maintien = valeurAuMaintien(bareme, regles, salaireBase, jours);
  const dixieme =
    valeurAuMaintien(bareme, regles, salaireBase, restants.reliquat) +
    (conges.precedente.acquis > 0
      ? proratiser(
          dixiemeDe(bareme, conges.precedente.brut),
          restants.precedente,
          conges.precedente.acquis,
        )
      : 0) +
    (enCoursAcquis > 0
      ? proratiser(dixiemeDe(bareme, conges.enCours.brut), restants.enCours, enCoursAcquis)
      : 0);
  let indemniteCompensatrice = Math.max(maintien, dixieme);

  const brutContrat = conges.brutContrat ?? 0;
  const indemniteFinContrat =
    contrat.cdd && contrat.indemniteFinContrat
      ? appliquerTaux(brutContrat, bareme.conges.indemniteFinContrat)
      : 0;
  if (contrat.cdd) {
    // Plancher : le dixième de la rémunération totale, indemnité de fin de contrat comprise,
    // à proportion des jours qui n'ont pas été pris.
    const acquis = restants.reliquat + conges.precedente.acquis + enCoursAcquis;
    const plancher =
      acquis > 0
        ? proratiser(dixiemeDe(bareme, brutContrat + indemniteFinContrat), jours, acquis)
        : 0;
    indemniteCompensatrice = Math.max(indemniteCompensatrice, plancher);
  }
  return {
    conges: {
      reliquat: 0,
      precedente: { ...conges.precedente, pris: conges.precedente.acquis },
      enCours: { ...conges.enCours, acquis: enCoursAcquis, pris: enCoursAcquis },
      brutContrat,
    },
    solde: { jours, indemniteCompensatrice, indemniteFinContrat },
  };
}
