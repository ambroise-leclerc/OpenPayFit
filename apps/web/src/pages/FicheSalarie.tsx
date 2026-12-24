import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { formaterEuros } from '@openpayfit/paie';
import type { Salarie, SalarieEnregistre } from '@openpayfit/api/contrats';
import { api, ErreurRequete } from '../api';
import { useDonnees } from '../donnees';
import {
  ecrireHeures,
  ecrireIban,
  ecrireMontant,
  ecrireTaux,
  hebdomadaire,
  lireHeures,
  lireMontant,
  lireTaux,
  mensualiser,
} from '../format';
import { useSession } from '../session';
import { Bouton, Carte, Case, Champ, Chargement, Message, Section, Segments, ui } from '../ui/ui';

interface Saisie {
  matricule: string;
  prenom: string;
  nom: string;
  numeroSecuriteSociale: string;
  adresse: string;
  codePostal: string;
  ville: string;
  emploi: string;
  classification: string;
  statut: Salarie['statut'];
  contrat: Salarie['contrat'];
  dateEntree: string;
  dateSortie: string;
  heuresHebdo: string;
  salaireBase: string;
  tauxImpot: string;
  dispenseSante: boolean;
  indemniteFinContrat: boolean;
  congesBrutContrat: string;
  iban: string;
  congesAcquis: string;
  congesPris: string;
  congesBrut: string;
  congesEnCours: string;
  congesBrutEnCours: string;
}

const jours = (centiemes: number | undefined) => (centiemes ? ecrireHeures(centiemes) : '');

function saisieInitiale(salarie: SalarieEnregistre | undefined, prochainMatricule: string): Saisie {
  return {
    matricule: salarie?.matricule ?? prochainMatricule,
    prenom: salarie?.prenom ?? '',
    nom: salarie?.nom ?? '',
    numeroSecuriteSociale: salarie?.numeroSecuriteSociale ?? '',
    adresse: salarie?.adresse ?? '',
    codePostal: salarie?.codePostal ?? '',
    ville: salarie?.ville ?? '',
    emploi: salarie?.emploi ?? '',
    classification: salarie?.classification ?? '',
    statut: salarie?.statut ?? 'non_cadre',
    contrat: salarie?.contrat ?? 'cdi',
    dateEntree: salarie?.dateEntree ?? '',
    dateSortie: salarie?.dateSortie ?? '',
    heuresHebdo: salarie ? ecrireHeures(hebdomadaire(salarie.heuresMensuelles) * 100) : '35',
    salaireBase: salarie ? ecrireMontant(salarie.salaireBase) : '',
    tauxImpot:
      salarie?.tauxImpot === null || salarie?.tauxImpot === undefined
        ? ''
        : ecrireTaux(salarie.tauxImpot),
    dispenseSante: salarie?.dispenseSante ?? false,
    iban: ecrireIban(salarie?.iban ?? null),
    congesAcquis: jours(salarie?.congesInitiaux?.acquis),
    congesPris: jours(salarie?.congesInitiaux?.pris),
    congesBrut: salarie?.congesInitiaux?.brut ? ecrireMontant(salarie.congesInitiaux.brut) : '',
    congesEnCours: jours(salarie?.congesInitiaux?.enCours),
    congesBrutEnCours: salarie?.congesInitiaux?.brutEnCours
      ? ecrireMontant(salarie.congesInitiaux.brutEnCours)
      : '',
    indemniteFinContrat: salarie?.indemniteFinContrat ?? true,
    congesBrutContrat: salarie?.congesInitiaux?.brutContrat
      ? ecrireMontant(salarie.congesInitiaux.brutContrat)
      : '',
  };
}

function Formulaire({
  salarie,
  prochainMatricule,
}: {
  salarie?: SalarieEnregistre;
  prochainMatricule: string;
}) {
  const naviguer = useNavigate();
  const { moi } = useSession();
  const [saisie, definirSaisie] = useState(() => saisieInitiale(salarie, prochainMatricule));
  const [champs, definirChamps] = useState<Record<string, string>>({});
  const [erreur, definirErreur] = useState<string | null>(null);
  const [enCours, definirEnCours] = useState(false);

  const modifier =
    <C extends keyof Saisie>(champ: C) =>
    (valeur: Saisie[C]) =>
      definirSaisie((precedente) => ({ ...precedente, [champ]: valeur }));

  const heuresHebdo = lireHeures(saisie.heuresHebdo);
  const salaireBase = lireMontant(saisie.salaireBase);
  const tauxHoraire =
    heuresHebdo && salaireBase ? Math.round((salaireBase / mensualiser(heuresHebdo)) * 100) : null;

  async function soumettre(evenement: FormEvent) {
    evenement.preventDefault();
    const tauxImpot = saisie.tauxImpot.trim() === '' ? null : lireTaux(saisie.tauxImpot);
    const locales: Record<string, string> = {};
    if (!heuresHebdo) locales.heuresMensuelles = 'Indiquez un nombre d’heures, par exemple 35.';
    if (salaireBase === null) locales.salaireBase = 'Indiquez un montant, par exemple 1 850,00.';
    if (saisie.tauxImpot.trim() !== '' && tauxImpot === null) locales.tauxImpot = 'Taux invalide.';
    if (!saisie.dateEntree) locales.dateEntree = 'Date requise.';
    // Situation de départ des congés : tout vide vaut « part de zéro ».
    const conges = {
      acquis: lireHeures(saisie.congesAcquis || '0'),
      pris: lireHeures(saisie.congesPris || '0'),
      brut: lireMontant(saisie.congesBrut || '0'),
      enCours: lireHeures(saisie.congesEnCours || '0'),
      brutEnCours: lireMontant(saisie.congesBrutEnCours || '0'),
      brutContrat: lireMontant(saisie.congesBrutContrat || '0'),
    };
    if (Object.values(conges).some((valeur) => valeur === null)) {
      locales.conges = 'Vérifiez les nombres saisis pour les congés.';
    }
    definirChamps(locales);
    definirErreur(null);
    if (Object.keys(locales).length > 0) return;

    const donnees: Salarie = {
      matricule: saisie.matricule,
      prenom: saisie.prenom,
      nom: saisie.nom,
      numeroSecuriteSociale: saisie.numeroSecuriteSociale,
      adresse: saisie.adresse,
      codePostal: saisie.codePostal,
      ville: saisie.ville,
      emploi: saisie.emploi,
      classification: saisie.classification,
      statut: saisie.statut,
      contrat: saisie.contrat,
      dateEntree: saisie.dateEntree,
      dateSortie: saisie.dateSortie || null,
      heuresMensuelles: mensualiser(heuresHebdo!),
      salaireBase: salaireBase!,
      tauxImpot,
      dispenseSante: saisie.dispenseSante,
      indemniteFinContrat: saisie.indemniteFinContrat,
      iban: saisie.iban.trim() === '' ? null : saisie.iban,
      congesInitiaux: Object.values(conges).some(Boolean)
        ? (conges as NonNullable<Salarie['congesInitiaux']>)
        : null,
    };
    definirEnCours(true);
    try {
      if (salarie) await api.modifierSalarie(salarie.id, donnees);
      else await api.creerSalarie(donnees);
      await naviguer('/salaries');
    } catch (cause) {
      if (cause instanceof ErreurRequete) {
        definirChamps(cause.champs);
        definirErreur(cause.message);
      } else {
        definirErreur('Erreur inattendue.');
      }
      definirEnCours(false);
    }
  }

  async function supprimer() {
    if (!salarie || !window.confirm(`Supprimer la fiche de ${salarie.prenom} ${salarie.nom} ?`))
      return;
    try {
      await api.supprimerSalarie(salarie.id);
      await naviguer('/salaries');
    } catch (cause) {
      definirErreur(cause instanceof ErreurRequete ? cause.message : 'Erreur inattendue.');
    }
  }

  return (
    <form onSubmit={(evenement) => void soumettre(evenement)} noValidate>
      <Section titre="Identité" intro="Telle qu’elle doit apparaître sur le bulletin.">
        <Champ
          libelle="Prénom"
          value={saisie.prenom}
          onChange={modifier('prenom')}
          erreur={champs.prenom}
        />
        <Champ libelle="Nom" value={saisie.nom} onChange={modifier('nom')} erreur={champs.nom} />
        <Champ
          className={ui.large}
          libelle="Numéro de sécurité sociale"
          value={saisie.numeroSecuriteSociale}
          onChange={modifier('numeroSecuriteSociale')}
          erreur={champs.numeroSecuriteSociale}
          inputMode="numeric"
          aide="Les 15 chiffres de la carte Vitale, clé comprise."
        />
        <Champ
          className={ui.large}
          libelle="Adresse"
          value={saisie.adresse}
          onChange={modifier('adresse')}
          erreur={champs.adresse}
        />
        <Champ
          libelle="Code postal"
          value={saisie.codePostal}
          onChange={modifier('codePostal')}
          erreur={champs.codePostal}
          inputMode="numeric"
        />
        <Champ
          libelle="Ville"
          value={saisie.ville}
          onChange={modifier('ville')}
          erreur={champs.ville}
        />
      </Section>

      <Section titre="Contrat" intro="Reprenez les termes du contrat de travail.">
        <Champ
          libelle="Emploi"
          value={saisie.emploi}
          onChange={modifier('emploi')}
          erreur={champs.emploi}
        />
        <Champ
          libelle="Classification"
          value={saisie.classification}
          onChange={modifier('classification')}
          erreur={champs.classification}
          aide="Niveau, groupe ou coefficient de la convention collective."
        />
        <Segments
          libelle="Statut"
          valeur={saisie.statut}
          onChange={modifier('statut')}
          options={[
            { valeur: 'non_cadre', libelle: 'Non-cadre' },
            { valeur: 'cadre', libelle: 'Cadre' },
          ]}
        />
        <Segments
          libelle="Contrat"
          valeur={saisie.contrat}
          onChange={modifier('contrat')}
          options={[
            { valeur: 'cdi', libelle: 'CDI' },
            { valeur: 'cdd', libelle: 'CDD' },
          ]}
        />
        <Champ
          libelle="Date d’entrée"
          type="date"
          value={saisie.dateEntree}
          onChange={modifier('dateEntree')}
          erreur={champs.dateEntree}
        />
        <Champ
          libelle="Date de sortie"
          type="date"
          value={saisie.dateSortie}
          onChange={modifier('dateSortie')}
          erreur={champs.dateSortie}
          aide="À remplir seulement au départ du salarié."
        />
        <Champ
          libelle="Matricule"
          value={saisie.matricule}
          onChange={modifier('matricule')}
          erreur={champs.matricule}
        />
      </Section>

      <Section titre="Rémunération" intro="Le salaire prévu au contrat, avant primes et absences.">
        <Champ
          libelle="Heures par semaine"
          value={saisie.heuresHebdo}
          onChange={modifier('heuresHebdo')}
          erreur={champs.heuresMensuelles}
          unite="h"
          inputMode="decimal"
          aide="35 pour un temps plein."
        />
        <Champ
          libelle="Salaire brut mensuel"
          value={saisie.salaireBase}
          onChange={modifier('salaireBase')}
          erreur={champs.salaireBase}
          unite="€"
          inputMode="decimal"
          aide={tauxHoraire ? `Soit ${formaterEuros(tauxHoraire)} brut de l’heure.` : undefined}
        />
      </Section>

      <Section titre="Impôt et mutuelle">
        <Champ
          libelle="Taux de prélèvement à la source"
          value={saisie.tauxImpot}
          onChange={modifier('tauxImpot')}
          erreur={champs.tauxImpot}
          unite="%"
          inputMode="decimal"
          aide="Transmis par l’administration fiscale. Laissez vide si vous ne l’avez pas : le taux neutre s’appliquera."
        />
        {moi?.structure?.complementaireSante && (
          <div className={ui.large}>
            <Case
              libelle="Dispensé de la mutuelle d’entreprise"
              aide="Par exemple s’il est déjà couvert par celle de son conjoint, justificatif à l’appui."
              cochee={saisie.dispenseSante}
              onChange={modifier('dispenseSante')}
            />
          </div>
        )}
      </Section>

      <Section
        titre="Congés payés"
        intro="À remplir seulement si le salarié était déjà en poste avant votre première paie ici. Ensuite, les compteurs se tiennent à jour seuls."
      >
        <Champ
          libelle="Jours acquis sur la période close"
          value={saisie.congesAcquis}
          onChange={modifier('congesAcquis')}
          erreur={champs.conges ?? champs['congesInitiaux.acquis']}
          unite="j"
          inputMode="decimal"
          aide="Jours ouvrables acquis du 1er juin au 31 mai derniers ; 30 pour une année complète."
        />
        <Champ
          libelle="Dont déjà pris"
          value={saisie.congesPris}
          onChange={modifier('congesPris')}
          erreur={champs['congesInitiaux.pris']}
          unite="j"
          inputMode="decimal"
        />
        <Champ
          libelle="Jours en cours d’acquisition"
          value={saisie.congesEnCours}
          onChange={modifier('congesEnCours')}
          erreur={champs['congesInitiaux.enCours']}
          unite="j"
          inputMode="decimal"
          aide="2,5 jours par mois depuis le 1er juin dernier."
        />
        <Champ
          libelle="Brut de la période close"
          value={saisie.congesBrut}
          onChange={modifier('congesBrut')}
          unite="€"
          inputMode="decimal"
          aide="Facultatif. Sert à vérifier si la règle du dixième est plus favorable que le maintien du salaire."
        />
        <Champ
          libelle="Brut depuis le 1er juin dernier"
          value={saisie.congesBrutEnCours}
          onChange={modifier('congesBrutEnCours')}
          unite="€"
          inputMode="decimal"
          aide="Facultatif, pour la même vérification."
        />
        {saisie.contrat === 'cdd' && (
          <>
            <Champ
              libelle="Brut versé depuis le début du contrat"
              value={saisie.congesBrutContrat}
              onChange={modifier('congesBrutContrat')}
              unite="€"
              inputMode="decimal"
              aide="Avant votre première paie ici ; sert aux indemnités de fin de contrat."
            />
            <div className={ui.large}>
              <Case
                libelle="Indemnité de fin de contrat due (10 %)"
                aide="Décochez pour un contrat saisonnier, un contrat aidé, ou si un CDI est proposé à la suite."
                cochee={saisie.indemniteFinContrat}
                onChange={modifier('indemniteFinContrat')}
              />
            </div>
          </>
        )}
      </Section>

      <Section
        titre="Paiement"
        intro="Facultatif : pour inclure ce salarié dans le fichier de virements."
      >
        <div className={ui.large}>
          <Champ
            libelle="IBAN du salarié"
            value={saisie.iban}
            onChange={modifier('iban')}
            erreur={champs.iban}
            autoComplete="off"
            spellCheck={false}
          />
        </div>
      </Section>

      <div className={ui.actions}>
        {erreur && <Message ton="alerte">{erreur}</Message>}
        {salarie && (
          <Bouton variante="discret" onClick={() => void supprimer()}>
            Supprimer la fiche
          </Bouton>
        )}
        <Link to="/salaries" className={`${ui.bouton} ${ui.secondaire}`}>
          Annuler
        </Link>
        <Bouton type="submit" enCours={enCours}>
          {salarie ? 'Enregistrer' : 'Ajouter le salarié'}
        </Bouton>
      </div>
    </form>
  );
}

export function FicheSalarie() {
  const { id } = useParams();
  const { donnees: salaries, erreur } = useDonnees(api.salaries, 'salaries');

  if (erreur) return <Message ton="alerte">{erreur}</Message>;
  if (!salaries) return <Chargement />;

  const salarie = salaries.find((s) => s.id === id);
  if (id && !salarie) return <Message ton="alerte">Ce salarié est introuvable.</Message>;
  const prochainMatricule = String(salaries.length + 1).padStart(4, '0');

  return (
    <>
      <div className={ui.entete}>
        <div>
          <h1>{salarie ? `${salarie.prenom} ${salarie.nom}` : 'Nouveau salarié'}</h1>
          <p>
            {salarie
              ? 'Les changements s’appliquent aux prochaines paies.'
              : 'Quatre rubriques, et la première paie est prête.'}
          </p>
        </div>
      </div>
      <Carte>
        <Formulaire
          key={salarie?.id ?? 'nouveau'}
          salarie={salarie}
          prochainMatricule={prochainMatricule}
        />
      </Carte>
    </>
  );
}
