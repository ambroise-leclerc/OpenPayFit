import { baremePour } from './baremes';
import { ErreurPaie } from './erreurs';
import type { Bareme } from './baremes/types';
import { appliquerTaux, arrondir, borner, proratiser } from './montants';
import type { Centimes, Taux } from './montants';
import { presenterRubriques } from './presentation';
import type {
  CodeRubrique,
  Cotisation,
  Cumuls,
  Employeur,
  EntreePaie,
  LigneRemuneration,
  ResultatPaie,
} from './types';

/** Assiette comprise entre `bas` et `haut` plafonds, pour un brut et un plafond cumulés. */
function tranche(brut: Centimes, plafond: Centimes, bas: number, haut: number): Centimes {
  return borner(brut, bas * plafond, haut * plafond) - bas * plafond;
}

/**
 * Coefficient de la réduction générale dégressive (SPEC-0002, règle PAIE-RGD-001).
 * Maximal au niveau du Smic, il décroît jusqu'à s'annuler au seuil d'éligibilité.
 */
export function coefficientReductionGenerale(
  bareme: Bareme,
  employeur: Pick<Employeur, 'effectif' | 'tauxAtmp'>,
  smic: Centimes,
  brut: Centimes,
): number {
  const { tMin, tDelta, puissance, seuilSmic, plafondAtmp } = bareme.reductionGenerale;
  if (brut <= 0 || brut >= seuilSmic * smic) return 0;
  // Un taux AT/MP inférieur à la part couverte réduit d'autant le coefficient maximal.
  const manqueAtmp = Math.max(0, plafondAtmp - employeur.tauxAtmp) / 100_000;
  const delta =
    (employeur.effectif === '50_et_plus' ? tDelta.fnalPlein : tDelta.fnalReduit) - manqueAtmp;
  const degressivite = Math.min(1, (0.5 * ((seuilSmic * smic) / brut - 1)) ** puissance);
  return Math.round((tMin + delta * degressivite) * 10_000) / 10_000;
}

/** Taux neutre de prélèvement à la source pour un net imposable mensuel (PAIE-PAS-002). */
export function tauxNeutre(bareme: Bareme, netImposable: Centimes): Taux {
  return bareme.tauxNeutre.find((tranche) => netImposable < tranche.jusqua)!.taux;
}

interface Contexte {
  entree: EntreePaie;
  bareme: Bareme;
  brut: Centimes;
  avant: Cumuls;
  apres: Cumuls;
}

/** Assiette du mois d'une tranche, par différence entre deux cumuls (régularisation progressive). */
function assietteTranche(c: Contexte, bas: number, haut: number): Centimes {
  return (
    tranche(c.apres.brut, c.apres.plafond, bas, haut) -
    tranche(c.avant.brut, c.avant.plafond, bas, haut)
  );
}

/** La contribution d'équilibre technique n'est due que si le brut cumulé dépasse le plafond cumulé. */
function assietteCet(c: Contexte, bas: number, haut: number): Centimes {
  const due = (cumuls: Cumuls) =>
    cumuls.brut > cumuls.plafond ? tranche(cumuls.brut, cumuls.plafond, bas, haut) : 0;
  return due(c.apres) - due(c.avant);
}

/** Assiette de la CSG et de la CRDS : abattement limité à 4 plafonds, contributions patronales en sus. */
function assietteCsg(c: Contexte, contributionsPatronales: Centimes): Centimes {
  const abattue = (cumuls: Cumuls) =>
    appliquerTaux(tranche(cumuls.brut, cumuls.plafond, 0, 4), c.bareme.assietteCsg) +
    Math.max(0, cumuls.brut - 4 * cumuls.plafond);
  return abattue(c.apres) - abattue(c.avant) + contributionsPatronales;
}

function cotisation(
  code: string,
  rubrique: CodeRubrique,
  libelle: string,
  assiette: Centimes,
  tauxSalarial: Taux | null,
  tauxPatronal: Taux | null,
  deductible = true,
): Cotisation {
  return {
    code,
    rubrique,
    libelle,
    assiette,
    tauxSalarial,
    montantSalarial: tauxSalarial === null ? 0 : appliquerTaux(assiette, tauxSalarial),
    tauxPatronal,
    montantPatronal: tauxPatronal === null ? 0 : appliquerTaux(assiette, tauxPatronal),
    deductible,
  };
}

function calculerRemuneration(entree: EntreePaie): LigneRemuneration[] {
  const lignes: LigneRemuneration[] = [
    {
      libelle: 'Salaire de base',
      quantite: entree.heuresMensuelles,
      tauxHoraire: Math.round((entree.salaireBase / entree.heuresMensuelles) * 10_000),
      montant: entree.salaireBase,
    },
  ];
  if (entree.heuresAbsence > 0) {
    lignes.push({
      libelle: 'Absence non rémunérée',
      quantite: entree.heuresAbsence,
      tauxHoraire: lignes[0]!.tauxHoraire,
      montant: -proratiser(entree.salaireBase, entree.heuresAbsence, entree.heuresMensuelles),
    });
  }
  for (const prime of entree.primes) {
    lignes.push({
      libelle: prime.libelle,
      quantite: null,
      tauxHoraire: null,
      montant: prime.montant,
    });
  }
  return lignes;
}

function verifier(entree: EntreePaie): void {
  if (entree.heuresMensuelles <= 0) throw new ErreurPaie('La durée mensuelle doit être positive.');
  if (entree.salaireBase < 0) throw new ErreurPaie('Le salaire de base ne peut pas être négatif.');
  if (entree.heuresAbsence < 0 || entree.heuresAbsence > entree.heuresMensuelles) {
    throw new ErreurPaie(
      'Les heures d’absence doivent être comprises entre 0 et la durée mensuelle.',
    );
  }
}

function calculerCotisations(c: Contexte): Cotisation[] {
  const { bareme: b, entree, brut } = c;
  const cadre = entree.statut === 'cadre';
  const t1 = assietteTranche(c, 0, 1);
  const t2 = assietteTranche(c, 1, 8);
  const jusqua4Plafonds = assietteTranche(c, 0, 4);
  const sante = entree.complementaireSante;
  const prevoyancePatronale = cadre ? appliquerTaux(t1, b.prevoyanceCadre) : 0;
  const csg = assietteCsg(c, (sante?.partPatronale ?? 0) + prevoyancePatronale);
  const moinsDe50 = entree.employeur.effectif !== '50_et_plus';
  const moinsDe11 = entree.employeur.effectif === 'moins_11';

  const lignes: Cotisation[] = [
    cotisation(
      'maladie',
      'sante',
      'Sécurité Sociale Maladie Maternité Invalidité Décès',
      brut,
      null,
      b.maladie.employeur,
    ),
  ];
  if (sante) {
    lignes.push({
      code: 'complementaire_sante',
      rubrique: 'sante',
      libelle: 'Complémentaire garanties frais de santé obligatoire',
      assiette: 0,
      tauxSalarial: null,
      montantSalarial: sante.partSalariale,
      tauxPatronal: null,
      montantPatronal: sante.partPatronale,
      deductible: true,
    });
  }
  if (cadre) {
    lignes.push(
      cotisation(
        'prevoyance_cadre',
        'conventionnelles',
        'Cotisations statutaires ou prévues par la convention collective',
        t1,
        null,
        b.prevoyanceCadre,
      ),
    );
  }

  lignes.push(
    cotisation(
      'atmp',
      'atmp',
      'Accidents du travail & maladies professionnelles',
      brut,
      null,
      entree.employeur.tauxAtmp,
    ),
    cotisation(
      'vieillesse_plafonnee',
      'retraite',
      'Sécurité Sociale Vieillesse plafonnée',
      t1,
      b.vieillessePlafonnee.salarie,
      b.vieillessePlafonnee.employeur,
    ),
    cotisation(
      'vieillesse_deplafonnee',
      'retraite',
      'Sécurité Sociale Vieillesse déplafonnée',
      brut,
      b.vieillesseDeplafonnee.salarie,
      b.vieillesseDeplafonnee.employeur,
    ),
    cotisation(
      'retraite_t1',
      'retraite',
      'Retraite complémentaire, CEG et CET T1',
      t1,
      b.retraiteComplementaire.tranche1.salarie,
      b.retraiteComplementaire.tranche1.employeur,
    ),
    cotisation(
      'ceg_t1',
      'retraite',
      'Retraite complémentaire, CEG et CET T1',
      t1,
      b.ceg.tranche1.salarie,
      b.ceg.tranche1.employeur,
    ),
    cotisation(
      'cet_t1',
      'retraite',
      'Retraite complémentaire, CEG et CET T1',
      assietteCet(c, 0, 1),
      b.cet.salarie,
      b.cet.employeur,
    ),
    cotisation(
      'retraite_t2',
      'retraite',
      'Retraite complémentaire, CEG et CET T2',
      t2,
      b.retraiteComplementaire.tranche2.salarie,
      b.retraiteComplementaire.tranche2.employeur,
    ),
    cotisation(
      'ceg_t2',
      'retraite',
      'Retraite complémentaire, CEG et CET T2',
      t2,
      b.ceg.tranche2.salarie,
      b.ceg.tranche2.employeur,
    ),
    cotisation(
      'cet_t2',
      'retraite',
      'Retraite complémentaire, CEG et CET T2',
      assietteCet(c, 1, 8),
      b.cet.salarie,
      b.cet.employeur,
    ),
    cotisation('famille', 'famille', 'Famille', brut, null, b.famille.employeur),
    cotisation(
      'chomage',
      'chomage',
      'Assurance chômage',
      jusqua4Plafonds,
      null,
      b.chomage.employeur,
    ),
    cotisation('ags', 'chomage', 'Assurance chômage', jusqua4Plafonds, null, b.ags),
  );
  if (cadre) {
    lignes.push(
      cotisation('apec', 'apec', 'Apec', jusqua4Plafonds, b.apec.salarie, b.apec.employeur),
    );
  }

  const autres = (code: string, assiette: Centimes, taux: Taux) =>
    cotisation(
      code,
      'autres_employeur',
      'Autres charges dues par l’employeur',
      assiette,
      null,
      taux,
    );
  lignes.push(
    moinsDe50 ? autres('fnal', t1, b.fnal.moinsDe50) : autres('fnal', brut, b.fnal.aPartirDe50),
    autres('csa', brut, b.csa),
    autres('dialogue_social', brut, b.dialogueSocial),
    autres('formation', brut, moinsDe11 ? b.formation.moinsDe11 : b.formation.aPartirDe11),
  );
  if (entree.employeur.assujettiTaxeApprentissage) {
    lignes.push(autres('taxe_apprentissage', brut, b.taxeApprentissage));
  }
  if (entree.employeur.tauxVersementMobilite > 0) {
    lignes.push(autres('versement_mobilite', brut, entree.employeur.tauxVersementMobilite));
  }
  if (!moinsDe11) {
    const assiette = (sante?.partPatronale ?? 0) + prevoyancePatronale;
    if (assiette > 0) lignes.push(autres('forfait_social', assiette, b.forfaitSocialPrevoyance));
  }

  lignes.push(
    cotisation(
      'csg_deductible',
      'csg_deductible',
      'CSG déductible de l’impôt sur le revenu',
      csg,
      b.csgDeductible,
      null,
    ),
    cotisation(
      'csg_non_deductible',
      'csg_non_deductible',
      'CSG/CRDS non déductible de l’impôt sur le revenu',
      csg,
      b.csgNonDeductible,
      null,
      false,
    ),
    cotisation(
      'crds',
      'csg_non_deductible',
      'CSG/CRDS non déductible de l’impôt sur le revenu',
      csg,
      b.crds,
      null,
      false,
    ),
  );

  const reduction = c.apres.reductionGenerale - c.avant.reductionGenerale;
  if (reduction !== 0) {
    lignes.push({
      code: 'reduction_generale',
      rubrique: 'allegements',
      libelle: 'Exonérations et allègements de cotisations',
      assiette: brut,
      tauxSalarial: null,
      montantSalarial: 0,
      tauxPatronal: null,
      montantPatronal: -reduction,
      deductible: true,
    });
  }
  return lignes.filter(
    (ligne) => ligne.assiette !== 0 || ligne.montantSalarial !== 0 || ligne.montantPatronal !== 0,
  );
}

const somme = (valeurs: number[]) => valeurs.reduce((total, valeur) => total + valeur, 0);

/**
 * Calcule la paie d'un salarié pour un mois. Fonction pure : mêmes entrées, même résultat.
 * Les règles appliquées sont spécifiées dans docs/specs/0002-calcul-de-la-paie.md.
 */
export function calculerPaie(entree: EntreePaie): ResultatPaie {
  verifier(entree);
  const bareme = baremePour(entree.periode);
  const avant = entree.cumulsAnterieurs;

  const remuneration = calculerRemuneration(entree);
  const brut = somme(remuneration.map((ligne) => ligne.montant));
  if (brut < 0) throw new ErreurPaie('La rémunération brute du mois ne peut pas être négative.');

  const heuresRemunerees = entree.heuresMensuelles - entree.heuresAbsence;
  const duree = bareme.dureeLegaleMensuelle;
  const plafond = proratiser(bareme.plafondMensuel, Math.min(heuresRemunerees, duree), duree);
  const smicMensuel = (horaire: Centimes) =>
    arrondir((((horaire * 35 * 52) / 12) * heuresRemunerees) / duree);
  const smic = smicMensuel(bareme.smicReductionGenerale);

  const cumulBrut = avant.brut + brut;
  const cumulSmic = avant.smic + smic;
  const coefficient = coefficientReductionGenerale(bareme, entree.employeur, cumulSmic, cumulBrut);
  const apres: Cumuls = {
    brut: cumulBrut,
    plafond: avant.plafond + plafond,
    smic: cumulSmic,
    reductionGenerale: arrondir(coefficient * cumulBrut),
    netImposable: 0,
    impot: 0,
  };

  const cotisations = calculerCotisations({ entree, bareme, brut, avant, apres });
  const obligatoires = cotisations.filter((ligne) => ligne.rubrique !== 'allegements');
  const totalSalarial = somme(obligatoires.map((ligne) => ligne.montantSalarial));
  const totalPatronal = somme(obligatoires.map((ligne) => ligne.montantPatronal));
  const allegements = apres.reductionGenerale - avant.reductionGenerale;

  const deductibles = somme(
    obligatoires.filter((ligne) => ligne.deductible).map((ligne) => ligne.montantSalarial),
  );
  const netImposable = brut - deductibles + (entree.complementaireSante?.partPatronale ?? 0);
  // En 2026, les contributions patronales de protection complémentaire restent hors du net social.
  const netSocial = brut - totalSalarial;
  const totalRemboursements = somme(entree.remboursements.map((ligne) => ligne.montant));
  const netAvantImpot = netSocial + totalRemboursements;
  const tauxImpot = entree.tauxImpot ?? tauxNeutre(bareme, netImposable);
  const montantImpot = appliquerTaux(Math.max(0, netImposable), tauxImpot);

  apres.netImposable = avant.netImposable + netImposable;
  apres.impot = avant.impot + montantImpot;

  const avertissements: string[] = [];
  if (brut < smicMensuel(bareme.smicHoraire)) {
    avertissements.push('La rémunération brute est inférieure au Smic pour la durée rémunérée.');
  }
  if (entree.tauxImpot === null) {
    avertissements.push(
      'Taux d’impôt non transmis par l’administration : le taux neutre du barème est appliqué.',
    );
  }
  if (entree.statut === 'cadre') {
    avertissements.push(
      'Prévoyance cadre calculée au minimum conventionnel (1,50 % de la tranche 1) : à ajuster selon votre contrat.',
    );
  }

  return {
    periode: entree.periode,
    bareme: bareme.id,
    remuneration,
    brut,
    heuresRemunerees,
    plafond,
    cotisations,
    rubriques: presenterRubriques(cotisations),
    totalSalarial,
    totalPatronal,
    netSocial,
    remboursements: entree.remboursements,
    netAvantImpot,
    netImposable,
    impot: {
      base: netImposable,
      taux: tauxImpot,
      montant: montantImpot,
      personnalise: entree.tauxImpot !== null,
    },
    netAPayer: netAvantImpot - montantImpot,
    allegements,
    totalVerseEmployeur: brut + totalPatronal - allegements + totalRemboursements,
    cumuls: apres,
    avertissements,
  };
}
