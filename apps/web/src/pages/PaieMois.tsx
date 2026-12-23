import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { bornesPeriode, estPeriode, formaterEuros, libellePeriode } from '@openpayfit/paie';
import type { LignePaie, Paie, Variables } from '@openpayfit/api/contrats';
import { api, ErreurRequete, liens, telechargerVirements } from '../api';
import { useDonnees } from '../donnees';
import { ecrireHeures, ecrireMontant, lireHeures, lireMontant } from '../format';
import { Bouton, Carte, Champ, Chargement, Message, ui } from '../ui/ui';
import styles from './PaieMois.module.css';

const total = (lignes: LignePaie[], valeur: (ligne: LignePaie) => number) =>
  lignes.reduce((somme, ligne) => somme + valeur(ligne), 0);

/** Durée légale mensuelle d'un temps plein, en centièmes d'heure. */
const DUREE_LEGALE = 15_167;

interface PropsAjustement {
  periode: string;
  ligne: LignePaie;
  onEnregistre: (ligne: LignePaie) => void;
  onAnnule: () => void;
}

/**
 * Éléments variables du mois. Une prime, une absence et un remboursement couvrent
 * l'essentiel des besoins ; le contrat de l'API en accepte davantage.
 */
function Ajustement({ periode, ligne, onEnregistre, onAnnule }: PropsAjustement) {
  const { variables } = ligne;
  const [libellePrime, definirLibellePrime] = useState(
    variables.primes[0]?.libelle ?? 'Prime exceptionnelle',
  );
  const [prime, definirPrime] = useState(ecrireMontant(variables.primes[0]?.montant ?? 0));
  const [absence, definirAbsence] = useState(ecrireHeures(variables.heuresAbsence));
  const [libelleFrais, definirLibelleFrais] = useState(
    variables.remboursements[0]?.libelle ?? 'Frais de transports',
  );
  const [frais, definirFrais] = useState(ecrireMontant(variables.remboursements[0]?.montant ?? 0));
  // Temps partiel : heures complémentaires (10 % puis 25 %) ; temps plein : supplémentaires (25 % puis 50 %).
  const tempsPartiel = (ligne.paie.remuneration[0]?.quantite ?? DUREE_LEGALE) < DUREE_LEGALE;
  const majorations = tempsPartiel ? ([10_000, 25_000] as const) : ([25_000, 50_000] as const);
  const heuresA = (majoration: number) =>
    ecrireHeures(variables.heuresMajorees.find((h) => h.majoration === majoration)?.heures ?? 0);
  const [heures1, definirHeures1] = useState(heuresA(majorations[0]));
  const [heures2, definirHeures2] = useState(heuresA(majorations[1]));
  const [champs, definirChamps] = useState<Record<string, string>>({});
  const [erreur, definirErreur] = useState<string | null>(null);
  const [enCours, definirEnCours] = useState(false);

  async function enregistrer() {
    const majorees1 = lireHeures(heures1 || '0');
    const majorees2 = lireHeures(heures2 || '0');
    const montantPrime = lireMontant(prime || '0');
    const heuresAbsence = lireHeures(absence || '0');
    const montantFrais = lireMontant(frais || '0');
    const locales: Record<string, string> = {};
    if (montantPrime === null) locales.prime = 'Montant invalide.';
    if (heuresAbsence === null) locales.heuresAbsence = 'Nombre d’heures invalide.';
    if (montantFrais === null) locales.frais = 'Montant invalide.';
    if (majorees1 === null) locales.heures1 = 'Nombre d’heures invalide.';
    if (majorees2 === null) locales.heures2 = 'Nombre d’heures invalide.';
    definirChamps(locales);
    definirErreur(null);
    if (Object.keys(locales).length > 0) return;

    const nouvelles: Variables = {
      primes: montantPrime
        ? [{ libelle: libellePrime, montant: montantPrime }, ...variables.primes.slice(1)]
        : [],
      heuresAbsence: heuresAbsence!,
      remboursements: montantFrais
        ? [{ libelle: libelleFrais, montant: montantFrais }, ...variables.remboursements.slice(1)]
        : [],
      heuresMajorees: [
        { heures: majorees1!, majoration: majorations[0] },
        { heures: majorees2!, majoration: majorations[1] },
        // Les majorations conventionnelles saisies autrement sont conservées.
        ...variables.heuresMajorees.filter(
          (h) => h.majoration !== majorations[0] && h.majoration !== majorations[1],
        ),
      ].filter((h) => h.heures > 0),
    };
    definirEnCours(true);
    try {
      onEnregistre(await api.enregistrerVariables(periode, ligne.salarie.id, nouvelles));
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

  return (
    <div className={styles.ajustement}>
      <div className={styles.champs}>
        <Champ libelle="Intitulé de la prime" value={libellePrime} onChange={definirLibellePrime} />
        <Champ
          libelle="Montant de la prime"
          value={prime}
          onChange={definirPrime}
          erreur={champs.prime ?? champs['primes.0.montant']}
          unite="€"
          inputMode="decimal"
          aide="Brut, soumis à cotisations."
        />
        <Champ
          libelle="Absence non rémunérée"
          value={absence}
          onChange={definirAbsence}
          erreur={champs.heuresAbsence}
          unite="h"
          inputMode="decimal"
          aide="Congé sans solde, absence injustifiée…"
        />
        <Champ
          libelle={`Heures ${tempsPartiel ? 'complémentaires' : 'supplémentaires'} à ${majorations[0] / 1000} %`}
          value={heures1}
          onChange={definirHeures1}
          erreur={champs.heures1}
          unite="h"
          inputMode="decimal"
          aide={
            tempsPartiel
              ? 'Jusqu’au dixième des heures du contrat.'
              : 'Les huit premières de chaque semaine, de la 36e à la 43e.'
          }
        />
        <Champ
          libelle={`Heures ${tempsPartiel ? 'complémentaires' : 'supplémentaires'} à ${majorations[1] / 1000} %`}
          value={heures2}
          onChange={definirHeures2}
          erreur={champs.heures2}
          unite="h"
          inputMode="decimal"
          aide={
            tempsPartiel
              ? 'Au-delà du dixième, si un accord le permet.'
              : 'À partir de la 44e heure de la semaine.'
          }
        />
        <Champ
          libelle="Intitulé du remboursement"
          value={libelleFrais}
          onChange={definirLibelleFrais}
        />
        <Champ
          libelle="Montant remboursé"
          value={frais}
          onChange={definirFrais}
          erreur={champs.frais}
          unite="€"
          inputMode="decimal"
          aide="Ajouté au net, sans cotisations."
        />
      </div>
      {erreur && <Message ton="alerte">{erreur}</Message>}
      <div className={styles.boutons}>
        <Bouton variante="secondaire" onClick={onAnnule}>
          Annuler
        </Bouton>
        <Bouton enCours={enCours} onClick={() => void enregistrer()}>
          Recalculer
        </Bouton>
      </div>
    </div>
  );
}

interface PropsLigne {
  paie: Paie;
  ligne: LignePaie;
  onChange: (ligne: LignePaie) => void;
}

function Ligne({ paie, ligne, onChange }: PropsLigne) {
  const [ouvert, definirOuvert] = useState(false);
  const brouillon = paie.statut === 'brouillon';
  const nom = `${ligne.salarie.prenom} ${ligne.salarie.nom}`;
  const ajuste =
    ligne.variables.primes.length > 0 ||
    ligne.variables.heuresAbsence > 0 ||
    ligne.variables.remboursements.length > 0;

  return (
    <li className={styles.ligne}>
      <div className={styles.resume}>
        <div className={styles.identite}>
          <strong>{nom}</strong>
          <small>
            {ligne.salarie.emploi}
            {ajuste && ' · éléments du mois saisis'}
          </small>
        </div>
        <div className={`${styles.montant} chiffres`}>
          <small>Brut</small>
          {formaterEuros(ligne.paie.brut)}
        </div>
        <div className={`${styles.montant} ${styles.net} chiffres`}>
          <small>Net à payer</small>
          {formaterEuros(ligne.paie.netAPayer)}
        </div>
        <div className={styles.actions}>
          {brouillon ? (
            <>
              <Bouton
                variante="discret"
                aria-expanded={ouvert}
                aria-label={`Ajuster la paie de ${nom}`}
                onClick={() => definirOuvert(!ouvert)}
              >
                Ajuster
              </Bouton>
              <a
                href={liens.apercu(paie.periode, ligne.salarie.id)}
                aria-label={`Aperçu du bulletin de ${nom}`}
                target="_blank"
                rel="noreferrer"
              >
                Aperçu
              </a>
            </>
          ) : (
            ligne.bulletinId && (
              <a
                href={liens.bulletin(ligne.bulletinId)}
                aria-label={`Bulletin (PDF) de ${nom}`}
                target="_blank"
                rel="noreferrer"
              >
                Bulletin (PDF)
              </a>
            )
          )}
        </div>
      </div>
      {brouillon && ligne.paie.avertissements.length > 0 && (
        <ul className={styles.avertissements}>
          {ligne.paie.avertissements.map((avertissement) => (
            <li key={avertissement}>{avertissement}</li>
          ))}
        </ul>
      )}
      {ouvert && brouillon && (
        <Ajustement
          periode={paie.periode}
          ligne={ligne}
          onAnnule={() => definirOuvert(false)}
          onEnregistre={(nouvelle) => {
            onChange(nouvelle);
            definirOuvert(false);
          }}
        />
      )}
    </li>
  );
}

function Validation({ paie, onValide }: { paie: Paie; onValide: (paie: Paie) => void }) {
  const [datePaiement, definirDatePaiement] = useState(bornesPeriode(paie.periode).fin);
  const [erreur, definirErreur] = useState<string | null>(null);
  const [enCours, definirEnCours] = useState(false);

  async function valider() {
    definirEnCours(true);
    definirErreur(null);
    try {
      onValide(await api.validerPaie(paie.periode, datePaiement));
    } catch (cause) {
      definirErreur(cause instanceof ErreurRequete ? cause.message : 'Erreur inattendue.');
      definirEnCours(false);
    }
  }

  if (paie.blocage) return <Message>{paie.blocage}</Message>;

  return (
    <Carte className={styles.validation}>
      <div>
        <h2>Tout est bon ?</h2>
        <p>
          La validation fige les bulletins de {libellePeriode(paie.periode)} et les rend
          téléchargeables.
        </p>
      </div>
      <Champ
        libelle="Date de paiement"
        type="date"
        value={datePaiement}
        onChange={definirDatePaiement}
      />
      <Bouton enCours={enCours} onClick={() => void valider()}>
        Valider la paie
      </Bouton>
      {erreur && <Message ton="alerte">{erreur}</Message>}
    </Carte>
  );
}

function Contenu({ periode }: { periode: string }) {
  const {
    donnees: paie,
    erreur,
    remplacer,
  } = useDonnees(() => api.paie(periode), `paie-${periode}`);
  const [erreurAction, definirErreurAction] = useState<string | null>(null);

  if (erreur) return <Message ton="alerte">{erreur}</Message>;
  if (!paie) return <Chargement />;

  const validee = paie.statut === 'validee';
  const remplacerLigne = (nouvelle: LignePaie) =>
    remplacer({
      ...paie,
      lignes: paie.lignes.map((ligne) =>
        ligne.salarie.id === nouvelle.salarie.id ? nouvelle : ligne,
      ),
    });

  async function rouvrir() {
    if (
      !window.confirm(
        'Rouvrir cette paie ? Les bulletins déjà édités seront remplacés à la prochaine validation.',
      )
    ) {
      return;
    }
    try {
      remplacer(await api.rouvrirPaie(periode));
    } catch (cause) {
      definirErreurAction(cause instanceof ErreurRequete ? cause.message : 'Erreur inattendue.');
    }
  }

  async function virements() {
    definirErreurAction(null);
    try {
      await telechargerVirements(periode);
    } catch (cause) {
      definirErreurAction(cause instanceof ErreurRequete ? cause.message : 'Erreur inattendue.');
    }
  }

  return (
    <>
      <div className={ui.entete}>
        <div>
          <p className={styles.fil}>
            <Link to="/">Accueil</Link> /
          </p>
          <h1>Paie de {libellePeriode(periode)}</h1>
          <p>
            {validee
              ? `Validée — payée le ${paie.datePaiement?.split('-').reverse().join('/')}.`
              : 'Brouillon : rien n’est figé tant que vous n’avez pas validé.'}
          </p>
        </div>
        {validee && (
          <a
            href={liens.bulletins(periode)}
            target="_blank"
            rel="noreferrer"
            className={`${ui.bouton} ${ui.principal}`}
          >
            Télécharger tous les bulletins
          </a>
        )}
      </div>

      {validee && (
        <Message ton="succes">
          Les bulletins sont prêts. Il vous reste à les remettre et à virer les salaires.{' '}
          <button type="button" className={styles.lien} onClick={() => void virements()}>
            Télécharger le fichier de virements pour la banque
          </button>
          {' · '}
          <a href={liens.ecritures(periode)} download className={styles.lien}>
            Télécharger les écritures pour la comptabilité
          </a>
        </Message>
      )}

      <dl className={styles.totaux}>
        <div>
          <dt>Salariés</dt>
          <dd className="chiffres">{paie.lignes.length}</dd>
        </div>
        <div>
          <dt>Net à verser</dt>
          <dd className="chiffres">{formaterEuros(total(paie.lignes, (l) => l.paie.netAPayer))}</dd>
        </div>
        <div>
          <dt>Coût total employeur</dt>
          <dd className="chiffres">
            {formaterEuros(total(paie.lignes, (l) => l.paie.totalVerseEmployeur))}
          </dd>
        </div>
      </dl>

      {paie.lignes.length > 0 && (
        <ul className={styles.lignes}>
          {paie.lignes.map((ligne) => (
            <Ligne key={ligne.salarie.id} paie={paie} ligne={ligne} onChange={remplacerLigne} />
          ))}
        </ul>
      )}

      {!validee && <Validation paie={paie} onValide={remplacer} />}
      {erreurAction && <Message ton="alerte">{erreurAction}</Message>}
      {validee && paie.rouvrable && (
        <p className={styles.rouvrir}>
          Une erreur ?{' '}
          <Bouton variante="discret" onClick={() => void rouvrir()}>
            Rouvrir cette paie
          </Bouton>
        </p>
      )}
    </>
  );
}

export function PaieMois() {
  const { periode } = useParams();
  if (!periode || !estPeriode(periode))
    return <Message ton="alerte">Ce mois n’existe pas.</Message>;
  return <Contenu key={periode} periode={periode} />;
}
