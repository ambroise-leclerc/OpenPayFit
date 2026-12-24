import { baremePour } from './baremes';
import {
  acquerirConges,
  CONGES_VIDES,
  indemniserConges,
  ouvrirPeriode,
  REGLES_LEGALES,
  solderConges,
} from './conges';
import type { IndemniteConges, SoldeFinContrat } from './conges';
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
  /** Rémunération des heures majorées du mois, et part exonérée d'impôt sur le revenu. */
  heures: { nombre: number; remuneration: Centimes; brutExonere: Centimes };
  /** Smic de référence du mois pour la réduction générale. */
  smic: Centimes;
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

const LIBELLE_MALADIE = 'Absence pour maladie';
const LIBELLE_ASSIMILEE = 'Absence pour accident du travail, maternité ou assimilée';

/** Heures du mois qui ne sont pas payées par l'employeur, tous motifs confondus. */
const heuresNonPayees = (entree: EntreePaie) =>
  entree.heuresAbsence + (entree.heuresMaladie ?? 0) + (entree.heuresAssimilees ?? 0);

function calculerRemuneration(
  entree: EntreePaie,
  indemnites: IndemniteConges[],
): LigneRemuneration[] {
  const lignes: LigneRemuneration[] = [
    {
      libelle: 'Salaire de base',
      quantite: entree.heuresMensuelles,
      tauxHoraire: Math.round((entree.salaireBase / entree.heuresMensuelles) * 10_000),
      montant: entree.salaireBase,
    },
  ];
  const absences: Array<[string, number]> = [
    ['Absence non rémunérée', entree.heuresAbsence],
    [LIBELLE_MALADIE, entree.heuresMaladie ?? 0],
    [LIBELLE_ASSIMILEE, entree.heuresAssimilees ?? 0],
  ];
  for (const [libelle, heures] of absences) {
    if (heures <= 0) continue;
    lignes.push({
      libelle,
      quantite: heures,
      tauxHoraire: lignes[0]!.tauxHoraire,
      montant: -proratiser(entree.salaireBase, heures, entree.heuresMensuelles),
    });
  }
  const tempsPartiel = entree.heuresMensuelles < baremePour(entree.periode).dureeLegaleMensuelle;
  for (const { heures, majoration } of entree.heuresMajorees ?? []) {
    const coefficient = 100_000 + majoration;
    lignes.push({
      libelle: `Heures ${tempsPartiel ? 'complémentaires' : 'supplémentaires'} majorées à ${majoration / 1000} %`,
      quantite: heures,
      tauxHoraire: Math.round(
        (entree.salaireBase / entree.heuresMensuelles) * (coefficient / 100_000) * 10_000,
      ),
      // Taux horaire du salaire de base, hors primes (BOSS, heures supplémentaires, § 310).
      montant: arrondir(
        (entree.salaireBase * heures * coefficient) / (entree.heuresMensuelles * 100_000),
      ),
    });
  }
  const jour = (iso: string) => iso.slice(5).split('-').reverse().join('/');
  for (const { prise, maintien, montant } of indemnites) {
    const dates = `du ${jour(prise.debut)} au ${jour(prise.fin)}`;
    lignes.push(
      {
        libelle: `Absence pour congés payés ${dates} (${prise.jours / 100} j)`,
        quantite: null,
        tauxHoraire: null,
        montant: -maintien,
      },
      {
        libelle: `Indemnité de congés payés ${dates}`,
        quantite: null,
        tauxHoraire: null,
        montant,
      },
    );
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
  if (
    entree.heuresAbsence < 0 ||
    (entree.heuresMaladie ?? 0) < 0 ||
    (entree.heuresAssimilees ?? 0) < 0 ||
    heuresNonPayees(entree) > entree.heuresMensuelles
  ) {
    throw new ErreurPaie(
      'Les heures d’absence doivent être comprises entre 0 et la durée mensuelle.',
    );
  }
  for (const prise of entree.conges ?? []) {
    if (prise.jours <= 0 || prise.fin < prise.debut) {
      throw new ErreurPaie('Un congé comporte au moins un jour, et finit après son début.');
    }
  }
  for (const { heures, majoration } of entree.heuresMajorees ?? []) {
    if (heures <= 0) throw new ErreurPaie('Un nombre d’heures majorées doit être positif.');
    // Aucun accord ne peut descendre sous 10 % (C. trav. L. 3121-33 et L. 3123-21).
    if (majoration < 10_000 || majoration > 100_000) {
      throw new ErreurPaie('La majoration des heures doit être comprise entre 10 % et 100 %.');
    }
  }
}

/** Cotisations salariales d'assurance vieillesse, de base et complémentaire (CSS L. 241-17). */
const VIEILLESSE_BASE = ['vieillesse_plafonnee', 'vieillesse_deplafonnee'];
const VIEILLESSE = [
  ...VIEILLESSE_BASE,
  'retraite_t1',
  'retraite_t2',
  'ceg_t1',
  'ceg_t2',
  'cet_t1',
  'cet_t2',
];
/** Cotisations patronales qui ne sont pas recouvrées par l'Urssaf. */
const HORS_URSSAF = ['complementaire_sante', 'prevoyance_cadre', 'apec', ...VIEILLESSE.slice(2)];

function allegement(
  code: string,
  assiette: Centimes,
  montantSalarial: Centimes,
  montantPatronal: Centimes,
): Cotisation {
  return {
    code,
    rubrique: 'allegements',
    libelle: 'Exonérations et allègements de cotisations',
    assiette,
    tauxSalarial: null,
    montantSalarial,
    tauxPatronal: null,
    montantPatronal,
    deductible: true,
  };
}

/**
 * Allègements propres aux heures supplémentaires et complémentaires (PAIE-HSU-003 et 004) :
 * réduction de cotisations salariales, puis déduction forfaitaire patronale.
 */
function allegementsHeures(c: Contexte, lignes: Cotisation[], reductionGenerale: Centimes) {
  const { bareme: b, entree, brut, heures } = c;
  if (heures.remuneration <= 0 || brut <= 0) return { lignes: [], plafonnee: false };
  const total = (codes: string[], part: 'montantSalarial' | 'montantPatronal') =>
    somme(lignes.filter((l) => codes.includes(l.code)).map((l) => l[part]));

  // Taux moyen des cotisations salariales de vieillesse sur toute la rémunération, plafonné.
  const tauxMoyen = Math.max(0, total(VIEILLESSE, 'montantSalarial')) / brut;
  const taux = Math.min(b.heuresSupplementaires.reductionSalarialeMax / 100_000, tauxMoyen);
  const theorique = arrondir(heures.remuneration * taux);
  // Elle ne s'impute que sur la vieillesse de base due pour le mois.
  const imputable = Math.max(0, total(VIEILLESSE_BASE, 'montantSalarial'));
  const reduction = Math.min(theorique, imputable);
  const resultat = [allegement('reduction_heures', heures.remuneration, -reduction, 0)];

  // La déduction patronale ne vaut que pour les heures supplémentaires d'un temps plein.
  if (entree.heuresMensuelles >= b.dureeLegaleMensuelle) {
    const { effectif, moinsDe20Salaries } = entree.employeur;
    const moinsDe20 = effectif === 'moins_11' || (effectif === 'de_11_a_49' && moinsDe20Salaries);
    const parHeure =
      b.heuresSupplementaires.deductionPatronale[moinsDe20 ? 'moinsDe20' : 'aPartirDe20'];
    const urssaf = somme(
      lignes.filter((l) => !HORS_URSSAF.includes(l.code)).map((l) => l.montantPatronal),
    );
    const deduction = Math.min(
      arrondir((heures.nombre * parHeure) / 100),
      Math.max(0, urssaf - reductionGenerale),
    );
    resultat.push(allegement('deduction_heures', 0, 0, -deduction));
  }
  return { lignes: resultat, plafonnee: reduction < theorique };
}

function calculerCotisations(c: Contexte): { lignes: Cotisation[]; reductionPlafonnee: boolean } {
  const { bareme: b, entree, brut } = c;
  const cadre = entree.statut === 'cadre';
  const t1 = assietteTranche(c, 0, 1);
  const t2 = assietteTranche(c, 1, 8);
  const jusqua4Plafonds = assietteTranche(c, 0, 4);
  const sante = entree.complementaireSante;
  const prevoyancePatronale = cadre ? appliquerTaux(t1, b.prevoyanceCadre) : 0;
  const csg = assietteCsg(c, (sante?.partPatronale ?? 0) + prevoyancePatronale);
  const csgHeures = appliquerTaux(c.heures.brutExonere, b.assietteCsg);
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
      csg - csgHeures,
      b.csgDeductible,
      null,
    ),
    cotisation(
      'csg_non_deductible',
      'csg_non_deductible',
      'CSG/CRDS non déductible de l’impôt sur le revenu',
      csg - csgHeures,
      b.csgNonDeductible,
      null,
      false,
    ),
    cotisation(
      'crds',
      'csg_non_deductible',
      'CSG/CRDS non déductible de l’impôt sur le revenu',
      csg - csgHeures,
      b.crds,
      null,
      false,
    ),
    // Sur les heures exonérées d'impôt, toute la CSG devient non déductible (PAIE-HSU-005).
    cotisation(
      'csg_heures',
      'csg_non_deductible',
      `CSG/CRDS sur heures ${entree.heuresMensuelles < b.dureeLegaleMensuelle ? 'complémentaires' : 'supplémentaires'}`,
      csgHeures,
      b.csgDeductible + b.csgNonDeductible + b.crds,
      null,
      false,
    ),
  );

  const reduction = c.apres.reductionGenerale - c.avant.reductionGenerale;
  const heures = allegementsHeures(c, lignes, reduction);
  if (reduction !== 0) lignes.push(allegement('reduction_generale', brut, 0, -reduction));
  lignes.push(...heures.lignes);
  return {
    lignes: lignes.filter(
      (ligne) => ligne.assiette !== 0 || ligne.montantSalarial !== 0 || ligne.montantPatronal !== 0,
    ),
    reductionPlafonnee: heures.plafonnee,
  };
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

  const regles = entree.reglesConges ?? REGLES_LEGALES;
  const anterieurs = entree.congesAnterieurs ?? CONGES_VIDES;
  const ouverture = ouvrirPeriode(bareme, regles, entree.periode, anterieurs);
  const prises = indemniserConges(
    bareme,
    regles,
    entree.salaireBase,
    ouverture.conges,
    entree.conges ?? [],
  );
  const remuneration = calculerRemuneration(entree, prises.indemnites);
  const heuresRemunerees = entree.heuresMensuelles - heuresNonPayees(entree);

  // Droits du mois, avant un éventuel solde de fin de contrat.
  const brutCourant = somme(remuneration.map((ligne) => ligne.montant));
  const retenue = (libelle: string) =>
    0 - (remuneration.find((ligne) => ligne.libelle === libelle)?.montant ?? 0);
  let compteurs = acquerirConges(bareme, regles, prises.conges, {
    heuresContrat: entree.heuresMensuelles,
    heuresMaladie: entree.heuresMaladie ?? 0,
    // Un mois fait seulement d'absence non rémunérée n'ouvre pas de droit.
    sansTravail:
      heuresRemunerees + (entree.heuresMaladie ?? 0) + (entree.heuresAssimilees ?? 0) === 0,
    brut:
      brutCourant -
      somme(entree.primes.filter((prime) => prime.horsConges).map((prime) => prime.montant)),
    retenueMaladie: retenue(LIBELLE_MALADIE),
    retenueAssimilee: retenue(LIBELLE_ASSIMILEE),
    brutContrat: brutCourant,
  });
  let solde: SoldeFinContrat | undefined;
  if (entree.finDeContrat) {
    const fin = solderConges(bareme, regles, entree.salaireBase, compteurs, entree.finDeContrat);
    compteurs = fin.conges;
    solde = fin.solde;
    const ajouter = (libelle: string, montant: Centimes) =>
      montant > 0 && remuneration.push({ libelle, quantite: null, tauxHoraire: null, montant });
    ajouter('Indemnité de fin de contrat', solde.indemniteFinContrat);
    ajouter(
      `Indemnité compensatrice de congés payés (${solde.jours / 100} j)`,
      solde.indemniteCompensatrice,
    );
  }
  const brut = somme(remuneration.map((ligne) => ligne.montant));
  if (brut < 0) throw new ErreurPaie('La rémunération brute du mois ne peut pas être négative.');

  const duree = bareme.dureeLegaleMensuelle;
  const heuresMajorees = somme((entree.heuresMajorees ?? []).map((ligne) => ligne.heures));
  const remunerationHeures = somme(
    remuneration.filter((ligne) => ligne.libelle.startsWith('Heures ')).map((l) => l.montant),
  );
  // Les heures complémentaires d'un temps partiel relèvent le plafond, sans dépasser le temps plein.
  const plafond = proratiser(
    bareme.plafondMensuel,
    Math.min(heuresRemunerees + heuresMajorees, duree),
    duree,
  );
  // Chaque heure majorée compte pour une heure au Smic, sans la majoration (BOSS, RGDU, § 650).
  const smicMensuel = (horaire: Centimes) =>
    arrondir((((horaire * 35 * 52) / 12) * heuresRemunerees) / duree) +
    arrondir((horaire * heuresMajorees) / 100);
  const smic = smicMensuel(bareme.smicReductionGenerale);

  const dejaExonere = avant.heuresExonerees ?? 0;
  const brutExonere = Math.min(
    remunerationHeures,
    Math.max(0, bareme.heuresSupplementaires.plafondExonerationBrut - dejaExonere),
  );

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
    heuresExonerees: dejaExonere + brutExonere,
  };

  const { lignes: cotisations, reductionPlafonnee } = calculerCotisations({
    entree,
    bareme,
    brut,
    heures: { nombre: heuresMajorees, remuneration: remunerationHeures, brutExonere },
    smic,
    avant,
    apres,
  });
  const obligatoires = cotisations.filter((ligne) => ligne.rubrique !== 'allegements');
  const exonerations = cotisations.filter((ligne) => ligne.rubrique === 'allegements');
  const totalSalarial = somme(obligatoires.map((ligne) => ligne.montantSalarial));
  const totalPatronal = somme(obligatoires.map((ligne) => ligne.montantPatronal));
  const allegements = 0 - somme(exonerations.map((ligne) => ligne.montantPatronal));
  const reductionSalariale = 0 - somme(exonerations.map((ligne) => ligne.montantSalarial));
  const deductionPatronale =
    0 - (exonerations.find((ligne) => ligne.code === 'deduction_heures')?.montantPatronal ?? 0);

  const deductibles =
    somme(obligatoires.filter((ligne) => ligne.deductible).map((ligne) => ligne.montantSalarial)) -
    reductionSalariale;
  const partPatronaleSante = entree.complementaireSante?.partPatronale ?? 0;
  // Les heures exonérées sortent du net imposable ; leur CSG est déjà classée non déductible.
  const netImposable = brut - deductibles + partPatronaleSante - brutExonere;
  const netExonere =
    brutExonere -
    appliquerTaux(appliquerTaux(brutExonere, bareme.assietteCsg), bareme.csgDeductible);
  const netDeCotisations = brut - totalSalarial + reductionSalariale;
  // Depuis 2027, la part patronale de protection complémentaire entre dans le net social (PAIE-NET-005).
  const protectionPatronale =
    partPatronaleSante +
    (cotisations.find((ligne) => ligne.code === 'prevoyance_cadre')?.montantPatronal ?? 0);
  const netSocial =
    netDeCotisations + (bareme.netSocialAvecProtectionComplementaire ? protectionPatronale : 0);
  const totalRemboursements = somme(entree.remboursements.map((ligne) => ligne.montant));
  const netAvantImpot = netDeCotisations + totalRemboursements;
  const tauxImpot = entree.tauxImpot ?? tauxNeutre(bareme, netImposable);
  const montantImpot = appliquerTaux(Math.max(0, netImposable), tauxImpot);

  apres.netImposable = avant.netImposable + netImposable;
  apres.impot = avant.impot + montantImpot;
  apres.netExonere = (avant.netExonere ?? 0) + netExonere;

  const avertissements: string[] = [];
  if (ouverture.reportes > 0) {
    avertissements.push(
      `${ouverture.reportes / 100} jour(s) de congés de la période close n’ont pas été pris : ils sont reportés. Vérifiez que ce report est bien convenu avec le salarié.`,
    );
  }
  if (ouverture.fractionnement > 0) {
    avertissements.push(
      `${ouverture.fractionnement / 100} jour(s) de fractionnement attribué(s) : une partie du congé principal reste à prendre hors de la période du 1er mai au 31 octobre.`,
    );
  }
  if ((entree.heuresMaladie ?? 0) > 0 || (entree.heuresAssimilees ?? 0) > 0) {
    avertissements.push(
      'L’absence est retenue sans maintien de salaire ni indemnités journalières : ajoutez en prime ce que votre convention ou la loi vous impose de maintenir.',
    );
  }
  if (entree.heuresAbsence > 0 && heuresRemunerees > 0) {
    avertissements.push(
      'Le mois ouvre droit à 2,5 jours de congés malgré l’absence non rémunérée : c’est le décompte le plus favorable au salarié.',
    );
  }
  if (prises.depassement > 0) {
    avertissements.push(
      `Congés pris au-delà des droits : ${prises.depassement / 100} jour(s) de plus que le solde.`,
    );
  }
  if (prises.indemnites.some((indemnite) => indemnite.dixieme > indemnite.maintien)) {
    avertissements.push(
      'L’indemnité de congés payés est calculée au dixième, plus favorable que le maintien du salaire.',
    );
  }
  if (brut < smicMensuel(bareme.smicHoraire)) {
    avertissements.push('La rémunération brute est inférieure au Smic pour la durée rémunérée.');
  }
  if (entree.tauxImpot === null) {
    avertissements.push(
      'Taux d’impôt non transmis par l’administration : le taux neutre du barème est appliqué.',
    );
  }
  if (bareme.provisoire) avertissements.push(bareme.provisoire);
  if (reductionPlafonnee) {
    avertissements.push(
      'La réduction salariale sur les heures majorées dépasse la cotisation vieillesse du mois : l’excédent, reportable, n’est pas appliqué.',
    );
  }
  if (remunerationHeures > brutExonere) {
    avertissements.push(
      'Le plafond annuel d’exonération d’impôt des heures supplémentaires est atteint : l’excédent est imposable.',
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
    ...(heuresMajorees > 0 && {
      heuresMajorees: {
        heures: heuresMajorees,
        remuneration: remunerationHeures,
        reductionSalariale,
        deductionPatronale,
        netExonere,
      },
    }),
    totalVerseEmployeur: brut + totalPatronal - allegements + totalRemboursements,
    cumuls: apres,
    conges: {
      compteurs,
      indemnites: prises.indemnites,
      unite: regles.unite,
      ...(solde && { solde }),
    },
    avertissements,
  };
}
