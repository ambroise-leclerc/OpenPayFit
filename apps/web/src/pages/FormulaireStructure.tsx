import { useState } from 'react';
import type { FormEvent } from 'react';
import type { Structure } from '@openpayfit/api/contrats';
import { api, ErreurRequete } from '../api';
import { ecrireIban, ecrireMontant, ecrireTaux, lireMontant, lireTaux } from '../format';
import { useSession } from '../session';
import { Bouton, Case, Champ, Message, Section, Segments, ui } from '../ui/ui';

interface Saisie {
  raisonSociale: string;
  forme: Structure['forme'];
  siret: string;
  codeNaf: string;
  adresse: string;
  codePostal: string;
  ville: string;
  conventionCollective: string;
  effectif: Structure['effectif'];
  tauxAtmp: string;
  assujettiTaxeApprentissage: boolean;
  moinsDeVingtSalaries: boolean;
  congesUnite: Structure['congesUnite'];
  congesAnneeCivile: boolean;
  congesFractionnement: boolean;
  tauxVersementMobilite: string;
  mutuelle: boolean;
  partSalariale: string;
  partPatronale: string;
  iban: string;
}

function saisieInitiale(structure: Structure | null): Saisie {
  return {
    raisonSociale: structure?.raisonSociale ?? '',
    forme: structure?.forme ?? 'association',
    siret: structure?.siret ?? '',
    codeNaf: structure?.codeNaf ?? '',
    adresse: structure?.adresse ?? '',
    codePostal: structure?.codePostal ?? '',
    ville: structure?.ville ?? '',
    conventionCollective: structure?.conventionCollective ?? '',
    effectif: structure?.effectif ?? 'moins_11',
    tauxAtmp: structure ? ecrireTaux(structure.tauxAtmp) : '',
    assujettiTaxeApprentissage: structure?.assujettiTaxeApprentissage ?? true,
    moinsDeVingtSalaries: structure?.moinsDeVingtSalaries ?? false,
    congesUnite: structure?.congesUnite ?? 'ouvrables',
    congesAnneeCivile: structure?.congesMoisReference === 1,
    congesFractionnement: structure?.congesFractionnement ?? true,
    tauxVersementMobilite: ecrireTaux(structure?.tauxVersementMobilite ?? 0),
    mutuelle: structure ? structure.complementaireSante !== null : false,
    partSalariale: ecrireMontant(structure?.complementaireSante?.partSalariale ?? 0),
    partPatronale: ecrireMontant(structure?.complementaireSante?.partPatronale ?? 0),
    iban: ecrireIban(structure?.iban ?? null),
  };
}

interface Props {
  libelleAction: string;
  onEnregistre?: () => void;
}

/** Formulaire de la structure, commun au démarrage guidé et aux réglages. */
export function FormulaireStructure({ libelleAction, onEnregistre }: Props) {
  const { moi, definir } = useSession();
  const [saisie, definirSaisie] = useState(() => saisieInitiale(moi?.structure ?? null));
  const [champs, definirChamps] = useState<Record<string, string>>({});
  const [erreur, definirErreur] = useState<string | null>(null);
  const [enCours, definirEnCours] = useState(false);
  const [enregistre, definirEnregistre] = useState(false);

  const modifier =
    <C extends keyof Saisie>(champ: C) =>
    (valeur: Saisie[C]) => {
      definirEnregistre(false);
      definirSaisie((precedente) => ({ ...precedente, [champ]: valeur }));
    };

  async function soumettre(evenement: FormEvent) {
    evenement.preventDefault();
    const tauxAtmp = lireTaux(saisie.tauxAtmp);
    const tauxVersementMobilite = lireTaux(saisie.tauxVersementMobilite || '0');
    const partSalariale = lireMontant(saisie.partSalariale);
    const partPatronale = lireMontant(saisie.partPatronale);
    const locales: Record<string, string> = {};
    if (tauxAtmp === null) locales.tauxAtmp = 'Indiquez un taux, par exemple 1,2.';
    if (tauxVersementMobilite === null) locales.tauxVersementMobilite = 'Taux invalide.';
    if (saisie.mutuelle && partSalariale === null) locales.partSalariale = 'Montant invalide.';
    if (saisie.mutuelle && partPatronale === null) locales.partPatronale = 'Montant invalide.';
    definirChamps(locales);
    definirErreur(null);
    if (Object.keys(locales).length > 0) return;

    definirEnCours(true);
    try {
      definir(
        await api.enregistrerStructure({
          raisonSociale: saisie.raisonSociale,
          forme: saisie.forme,
          siret: saisie.siret,
          codeNaf: saisie.codeNaf,
          adresse: saisie.adresse,
          codePostal: saisie.codePostal,
          ville: saisie.ville,
          conventionCollective: saisie.conventionCollective,
          effectif: saisie.effectif,
          tauxAtmp: tauxAtmp!,
          assujettiTaxeApprentissage: saisie.assujettiTaxeApprentissage,
          moinsDeVingtSalaries: saisie.effectif === 'de_11_a_49' && saisie.moinsDeVingtSalaries,
          congesUnite: saisie.congesUnite,
          // Un autre mois, fixé par accord, se conserve tel qu'il est enregistré.
          congesMoisReference: saisie.congesAnneeCivile
            ? 1
            : moi?.structure && moi.structure.congesMoisReference !== 1
              ? moi.structure.congesMoisReference
              : 6,
          congesFractionnement: saisie.congesFractionnement,
          tauxVersementMobilite: tauxVersementMobilite!,
          complementaireSante: saisie.mutuelle
            ? { partSalariale: partSalariale!, partPatronale: partPatronale! }
            : null,
          iban: saisie.iban.trim() === '' ? null : saisie.iban,
        }),
      );
      definirEnregistre(true);
      onEnregistre?.();
    } catch (cause) {
      if (cause instanceof ErreurRequete) {
        definirChamps(cause.champs);
        definirErreur(cause.message);
      } else {
        definirErreur('Erreur inattendue.');
      }
    } finally {
      definirEnCours(false);
    }
  }

  return (
    <form onSubmit={(evenement) => void soumettre(evenement)} noValidate>
      <Section
        titre="Identité"
        intro="Ces informations figurent en tête de chaque bulletin de paie."
      >
        <Champ
          className={ui.large}
          libelle="Nom de la structure"
          value={saisie.raisonSociale}
          onChange={modifier('raisonSociale')}
          erreur={champs.raisonSociale}
        />
        <div className={ui.large}>
          <Segments
            libelle="Forme"
            valeur={saisie.forme}
            onChange={modifier('forme')}
            options={[
              { valeur: 'association', libelle: 'Association' },
              { valeur: 'entreprise', libelle: 'Entreprise' },
            ]}
          />
        </div>
        <Champ
          libelle="SIRET"
          value={saisie.siret}
          onChange={modifier('siret')}
          erreur={champs.siret}
          inputMode="numeric"
          aide="14 chiffres, visibles sur votre avis de situation Sirene."
        />
        <Champ
          libelle="Code APE"
          value={saisie.codeNaf}
          onChange={modifier('codeNaf')}
          erreur={champs.codeNaf}
          aide="Par exemple 9499Z. À partir de janvier 2027, indiquez le code de la nomenclature NAF 2025 communiqué par l’Insee."
        />
        <Champ
          className={ui.large}
          libelle="Adresse"
          value={saisie.adresse}
          onChange={modifier('adresse')}
          erreur={champs.adresse}
          autoComplete="street-address"
        />
        <Champ
          libelle="Code postal"
          value={saisie.codePostal}
          onChange={modifier('codePostal')}
          erreur={champs.codePostal}
          inputMode="numeric"
          autoComplete="postal-code"
        />
        <Champ
          libelle="Ville"
          value={saisie.ville}
          onChange={modifier('ville')}
          erreur={champs.ville}
        />
        <Champ
          className={ui.large}
          libelle="Convention collective"
          value={saisie.conventionCollective}
          onChange={modifier('conventionCollective')}
          erreur={champs.conventionCollective}
          aide="Par exemple « ÉCLAT (animation) — IDCC 1518 ». Indiquez « Aucune » si vous n’en appliquez pas."
        />
      </Section>

      <Section
        titre="Cotisations"
        intro="Quelques réglages suffisent : les taux légaux sont tenus à jour par OpenPayFit."
      >
        <div className={ui.large}>
          <Segments
            libelle="Nombre de salariés"
            valeur={saisie.effectif}
            onChange={modifier('effectif')}
            options={[
              { valeur: 'moins_11', libelle: 'Moins de 11' },
              { valeur: 'de_11_a_49', libelle: 'De 11 à 49' },
              { valeur: '50_et_plus', libelle: '50 et plus' },
            ]}
          />
        </div>
        {saisie.effectif === 'de_11_a_49' && (
          <div className={ui.large}>
            <Case
              libelle="Moins de 20 salariés"
              aide="Ce seuil fixe l’allègement patronal sur les heures supplémentaires : 1,50 € par heure en dessous de 20 salariés, 0,50 € à partir de 20."
              cochee={saisie.moinsDeVingtSalaries}
              onChange={modifier('moinsDeVingtSalaries')}
            />
          </div>
        )}
        <Champ
          libelle="Taux accidents du travail"
          value={saisie.tauxAtmp}
          onChange={modifier('tauxAtmp')}
          erreur={champs.tauxAtmp}
          unite="%"
          inputMode="decimal"
          aide="Notifié chaque année par votre Carsat ; consultable sur net-entreprises.fr."
        />
        <Champ
          libelle="Versement mobilité"
          value={saisie.tauxVersementMobilite}
          onChange={modifier('tauxVersementMobilite')}
          erreur={champs.tauxVersementMobilite}
          unite="%"
          inputMode="decimal"
          aide="Laissez 0 en dessous de 11 salariés."
        />
        <div className={ui.large}>
          <Case
            libelle="Soumise à la taxe d’apprentissage"
            aide="Cas général. Depuis le 1er mars 2026, les associations y sont soumises elles aussi."
            cochee={saisie.assujettiTaxeApprentissage}
            onChange={modifier('assujettiTaxeApprentissage')}
          />
        </div>
      </Section>

      <Section titre="Mutuelle" intro="La complémentaire santé collective, si vous en avez une.">
        <div className={ui.large}>
          <Case
            libelle="Nous avons une mutuelle d’entreprise"
            cochee={saisie.mutuelle}
            onChange={modifier('mutuelle')}
          />
        </div>
        {saisie.mutuelle && (
          <>
            <Champ
              libelle="Part du salarié, par mois"
              value={saisie.partSalariale}
              onChange={modifier('partSalariale')}
              erreur={champs.partSalariale}
              unite="€"
              inputMode="decimal"
            />
            <Champ
              libelle="Part de l’employeur, par mois"
              value={saisie.partPatronale}
              onChange={modifier('partPatronale')}
              erreur={champs.partPatronale}
              unite="€"
              inputMode="decimal"
            />
          </>
        )}
      </Section>

      <Section
        titre="Congés payés"
        intro="Les règles du code du travail conviennent à défaut d’accord ; ne changez que ce que votre convention prévoit."
      >
        <div className={ui.large}>
          <Segments
            libelle="Décompte des congés"
            valeur={saisie.congesUnite}
            onChange={modifier('congesUnite')}
            options={[
              { valeur: 'ouvrables', libelle: 'Jours ouvrables (30 par an)' },
              { valeur: 'ouvres', libelle: 'Jours ouvrés (25 par an)' },
            ]}
          />
        </div>
        <div className={ui.large}>
          <Case
            libelle="Les congés s’acquièrent sur l’année civile"
            aide="Sinon du 1er juin au 31 mai, comme le prévoit la loi à défaut d’accord."
            cochee={saisie.congesAnneeCivile}
            onChange={modifier('congesAnneeCivile')}
          />
        </div>
        <div className={ui.large}>
          <Case
            libelle="Attribuer les jours de fractionnement"
            aide="Un ou deux jours de plus quand une partie du congé principal est prise après le 31 octobre. Décochez si un accord ou les salariés y ont renoncé."
            cochee={saisie.congesFractionnement}
            onChange={modifier('congesFractionnement')}
          />
        </div>
      </Section>

      <Section
        titre="Compte bancaire"
        intro="Facultatif : il sert à préparer le fichier de virements des salaires pour votre banque."
      >
        <div className={ui.large}>
          <Champ
            libelle="IBAN de la structure"
            value={saisie.iban}
            onChange={modifier('iban')}
            erreur={champs.iban}
            autoComplete="off"
            spellCheck={false}
            aide="Il figure sur votre relevé d’identité bancaire."
          />
        </div>
      </Section>

      <div className={ui.actions}>
        {erreur && <Message ton="alerte">{erreur}</Message>}
        {enregistre && <Message ton="succes">Modifications enregistrées.</Message>}
        <Bouton type="submit" enCours={enCours}>
          {libelleAction}
        </Bouton>
      </div>
    </form>
  );
}
