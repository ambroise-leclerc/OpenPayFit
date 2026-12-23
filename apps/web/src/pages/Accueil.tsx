import { Link } from 'react-router-dom';
import { formaterEuros, libellePeriode } from '@openpayfit/paie';
import { api, liens } from '../api';
import { useDonnees } from '../donnees';
import { majuscule } from '../format';
import { useSession } from '../session';
import { Carte, Chargement, Message, ui } from '../ui/ui';
import styles from './Accueil.module.css';

export function Accueil() {
  const { moi } = useSession();
  const tableau = useDonnees(api.tableauDeBord, 'tableau');
  const salaries = useDonnees(api.salaries, 'salaries');

  const erreur = tableau.erreur ?? salaries.erreur;
  if (erreur) return <Message ton="alerte">{erreur}</Message>;
  if (!tableau.donnees || !salaries.donnees) return <Chargement />;

  const { periodeCourante, paies } = tableau.donnees;
  const prenom = moi?.utilisateur.nom.split(' ')[0];
  const aucunSalarie = salaries.donnees.length === 0;

  return (
    <>
      <div className={ui.entete}>
        <div>
          <h1>Bonjour {prenom}</h1>
          <p>{moi?.structure?.raisonSociale}</p>
        </div>
      </div>

      {aucunSalarie ? (
        <Carte className={styles.aLaUne}>
          <p className={styles.surtitre}>Étape 2 sur 2</p>
          <h2>Ajoutez votre premier salarié</h2>
          <p>
            Votre structure est prête. Il ne manque qu’un salarié pour préparer la première paie.
          </p>
          <Link to="/salaries/nouveau" className={`${ui.bouton} ${ui.principal}`}>
            Ajouter un salarié
          </Link>
        </Carte>
      ) : (
        <Carte className={styles.aLaUne}>
          <p className={styles.surtitre}>À faire</p>
          <h2>Paie de {libellePeriode(periodeCourante)}</h2>
          <p>
            Vérifiez les éléments du mois — primes, absences, remboursements — puis validez : les
            bulletins sont édités aussitôt.
          </p>
          <Link to={`/paies/${periodeCourante}`} className={`${ui.bouton} ${ui.principal}`}>
            Préparer la paie
          </Link>
        </Carte>
      )}

      {paies.length > 0 && (
        <section className={styles.historique} aria-labelledby="titre-historique">
          <h2 id="titre-historique">Paies validées</h2>
          <ul>
            {paies.map((paie) => (
              <li key={paie.periode}>
                <Link to={`/paies/${paie.periode}`} className={styles.mois}>
                  {majuscule(libellePeriode(paie.periode))}
                </Link>
                <span>
                  {paie.salaries} bulletin{paie.salaries > 1 ? 's' : ''}
                </span>
                <span className="chiffres">
                  <small>Net versé</small> {formaterEuros(paie.netAPayer)}
                </span>
                <span className="chiffres">
                  <small>Coût total</small> {formaterEuros(paie.totalVerseEmployeur)}
                </span>
                <a href={liens.bulletins(paie.periode)} target="_blank" rel="noreferrer">
                  Bulletins (PDF)
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
