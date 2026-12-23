import { Link } from 'react-router-dom';
import { formaterEuros } from '@openpayfit/paie';
import { api } from '../api';
import { useDonnees } from '../donnees';
import { Carte, Chargement, Message, ui } from '../ui/ui';
import styles from './Salaries.module.css';

const dateFr = (iso: string) => iso.split('-').reverse().join('/');

export function Salaries() {
  const { donnees: salaries, erreur } = useDonnees(api.salaries, 'salaries');

  if (erreur) return <Message ton="alerte">{erreur}</Message>;
  if (!salaries) return <Chargement />;

  return (
    <>
      <div className={ui.entete}>
        <div>
          <h1>Salariés</h1>
          <p>
            {salaries.length === 0
              ? 'Personne pour l’instant.'
              : `${salaries.length} fiche${salaries.length > 1 ? 's' : ''}, anciens salariés compris.`}
          </p>
        </div>
        <Link to="/salaries/nouveau" className={`${ui.bouton} ${ui.principal}`}>
          Ajouter un salarié
        </Link>
      </div>

      {salaries.length === 0 ? (
        <Carte className={styles.vide}>
          <h2>Ajoutez votre premier salarié</h2>
          <p>
            Munissez-vous de son contrat et de son numéro de sécurité sociale : c’est l’affaire de
            trois minutes.
          </p>
          <Link to="/salaries/nouveau" className={`${ui.bouton} ${ui.principal}`}>
            Ajouter un salarié
          </Link>
        </Carte>
      ) : (
        <ul className={styles.liste}>
          {salaries.map((salarie) => (
            <li key={salarie.id}>
              <Link to={`/salaries/${salarie.id}`}>
                <span className={styles.pastille} aria-hidden="true">
                  {salarie.prenom.charAt(0)}
                  {salarie.nom.charAt(0)}
                </span>
                <span className={styles.identite}>
                  <strong>
                    {salarie.prenom} {salarie.nom}
                  </strong>
                  <small>
                    {salarie.emploi}
                    {salarie.dateSortie && ` · sorti le ${dateFr(salarie.dateSortie)}`}
                  </small>
                </span>
                <span className={`${styles.salaire} chiffres`}>
                  {formaterEuros(salarie.salaireBase)}
                  <small>brut par mois</small>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
