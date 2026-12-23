import type { CodeRubrique, Cotisation, LigneBulletin, Rubrique } from './types';

/**
 * Ordre et intitulés des cotisations obligatoires du modèle réglementaire (SPEC-0003).
 * Les exonérations n'en font pas partie : le modèle les présente après le total.
 */
const RUBRIQUES: ReadonlyArray<{ code: CodeRubrique; libelle: string }> = [
  { code: 'sante', libelle: 'Santé' },
  { code: 'atmp', libelle: 'Accidents du travail & maladies professionnelles' },
  { code: 'retraite', libelle: 'Retraite' },
  { code: 'famille', libelle: 'Famille' },
  { code: 'chomage', libelle: 'Assurance chômage' },
  { code: 'apec', libelle: 'Apec' },
  { code: 'autres_employeur', libelle: 'Autres charges dues par l’employeur' },
  {
    code: 'conventionnelles',
    libelle: 'Cotisations statutaires ou prévues par la convention collective',
  },
  { code: 'csg_deductible', libelle: 'CSG déductible de l’impôt sur le revenu' },
  { code: 'csg_non_deductible', libelle: 'CSG/CRDS non déductible de l’impôt sur le revenu' },
];

/** Rubrique où seule la somme due par l'employeur est affichée, sans base ni taux. */
const SANS_BASE = new Set<CodeRubrique>(['autres_employeur']);

/**
 * Regroupe les cotisations élémentaires portant le même libellé en une ligne de bulletin.
 * La base et le taux ne sont affichés que s'ils décrivent fidèlement le regroupement :
 * même assiette pour toutes les composantes.
 */
function regrouper(rubrique: CodeRubrique, cotisations: Cotisation[]): LigneBulletin {
  const premiere = cotisations[0]!;
  const assiettes = cotisations.filter((c) => c.assiette !== 0);
  const homogene = assiettes.every((c) => c.assiette === assiettes[0]!.assiette);
  const avecBase = homogene && assiettes.length > 0 && !SANS_BASE.has(rubrique);
  const montantSalarial = cotisations.reduce((total, c) => total + c.montantSalarial, 0);
  const tauxSalarial = cotisations.reduce((total, c) => total + (c.tauxSalarial ?? 0), 0);
  const partSalariale = cotisations.some((c) => c.tauxSalarial !== null || c.montantSalarial !== 0);
  const partPatronale = cotisations.some((c) => c.tauxPatronal !== null || c.montantPatronal !== 0);

  return {
    libelle: premiere.libelle,
    base: avecBase ? assiettes[0]!.assiette : null,
    tauxSalarial: avecBase && tauxSalarial > 0 ? tauxSalarial : null,
    montantSalarial: partSalariale ? montantSalarial : null,
    montantPatronal: partPatronale
      ? cotisations.reduce((total, c) => total + c.montantPatronal, 0)
      : null,
  };
}

export function presenterRubriques(cotisations: Cotisation[]): Rubrique[] {
  return RUBRIQUES.flatMap(({ code, libelle }) => {
    const groupes = new Map<string, Cotisation[]>();
    for (const c of cotisations) {
      if (c.rubrique !== code) continue;
      groupes.set(c.libelle, [...(groupes.get(c.libelle) ?? []), c]);
    }
    if (groupes.size === 0) return [];
    return [{ code, libelle, lignes: [...groupes.values()].map((g) => regrouper(code, g)) }];
  });
}
