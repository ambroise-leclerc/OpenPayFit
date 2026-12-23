import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, ErreurRequete } from '../api';
import { Logo } from '../Cadre';
import { Bouton, Carte, Champ, Message } from '../ui/ui';
import styles from './Connexion.module.css';

/**
 * Mot de passe oublié : sans jeton dans l'adresse, on demande le lien ;
 * avec le jeton reçu par courriel, on choisit le nouveau mot de passe.
 */
export function MotDePasse() {
  const [parametres] = useSearchParams();
  const jeton = parametres.get('jeton');
  const [email, definirEmail] = useState('');
  const [motDePasse, definirMotDePasse] = useState('');
  const [erreur, definirErreur] = useState<ErreurRequete | null>(null);
  const [enCours, definirEnCours] = useState(false);
  const [fait, definirFait] = useState(false);

  async function soumettre(evenement: FormEvent) {
    evenement.preventDefault();
    definirEnCours(true);
    definirErreur(null);
    try {
      if (jeton) await api.reinitialiserMotDePasse({ jeton, motDePasse });
      else await api.demanderReinitialisation(email);
      definirFait(true);
    } catch (cause) {
      definirErreur(
        cause instanceof ErreurRequete ? cause : new ErreurRequete(0, 'Erreur inattendue.'),
      );
    } finally {
      definirEnCours(false);
    }
  }

  return (
    <main className={styles.page}>
      <div className={styles.accroche}>
        <Logo />
        <h1>{jeton ? 'Choisissez un nouveau mot de passe.' : 'Mot de passe oublié ?'}</h1>
      </div>
      <Carte className={styles.formulaire}>
        <h2>{jeton ? 'Nouveau mot de passe' : 'Recevoir un lien'}</h2>
        {fait ? (
          <Message ton="succes">
            {jeton
              ? 'Votre mot de passe est modifié. Vous pouvez vous connecter.'
              : 'Si un compte existe avec cette adresse, un lien valable une heure vient de lui être envoyé.'}
          </Message>
        ) : (
          <form onSubmit={(evenement) => void soumettre(evenement)} noValidate>
            {jeton ? (
              <Champ
                libelle="Nouveau mot de passe"
                type="password"
                value={motDePasse}
                onChange={definirMotDePasse}
                erreur={erreur?.champs.motDePasse}
                aide="Au moins 10 caractères."
                autoComplete="new-password"
              />
            ) : (
              <Champ
                libelle="Adresse e-mail"
                type="email"
                value={email}
                onChange={definirEmail}
                autoComplete="email"
              />
            )}
            {erreur && Object.keys(erreur.champs).length === 0 && (
              <Message ton="alerte">{erreur.message}</Message>
            )}
            <Bouton type="submit" enCours={enCours}>
              {jeton ? 'Enregistrer le mot de passe' : 'Envoyer le lien'}
            </Bouton>
          </form>
        )}
        <p className={styles.bascule}>
          <Link to="/connexion">Revenir à la connexion</Link>
        </p>
      </Carte>
    </main>
  );
}
