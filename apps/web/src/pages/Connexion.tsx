import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api, ErreurRequete } from '../api';
import { Logo } from '../Cadre';
import { useSession } from '../session';
import { Bouton, Carte, Champ, Message } from '../ui/ui';
import styles from './Connexion.module.css';

export function Connexion({ mode }: { mode: 'connexion' | 'inscription' }) {
  const { definir } = useSession();
  const inscription = mode === 'inscription';
  const [nom, definirNom] = useState('');
  const [email, definirEmail] = useState('');
  const [motDePasse, definirMotDePasse] = useState('');
  const [erreur, definirErreur] = useState<ErreurRequete | null>(null);
  const [enCours, definirEnCours] = useState(false);

  async function soumettre(evenement: FormEvent) {
    evenement.preventDefault();
    definirEnCours(true);
    definirErreur(null);
    try {
      definir(
        inscription
          ? await api.inscrire({ nom, email, motDePasse })
          : await api.connecter({ email, motDePasse }),
      );
    } catch (cause) {
      definirErreur(
        cause instanceof ErreurRequete ? cause : new ErreurRequete(0, 'Erreur inattendue.'),
      );
      definirEnCours(false);
    }
  }

  return (
    <main className={styles.page}>
      <div className={styles.accroche}>
        <Logo />
        <h1>La paie de votre association, sans prise de tête.</h1>
        <ul>
          <li>Des bulletins conformes au modèle officiel, prêts en quelques minutes.</li>
          <li>Trois écrans, zéro jargon : vous êtes guidé à chaque étape.</li>
          <li>Logiciel libre, données hébergées chez vous ou en France.</li>
        </ul>
      </div>
      <Carte className={styles.formulaire}>
        <h2>{inscription ? 'Créer votre compte' : 'Se connecter'}</h2>
        <form onSubmit={(evenement) => void soumettre(evenement)} noValidate>
          {inscription && (
            <Champ
              libelle="Votre nom"
              value={nom}
              onChange={definirNom}
              erreur={erreur?.champs.nom}
              autoComplete="name"
            />
          )}
          <Champ
            libelle="Adresse e-mail"
            type="email"
            value={email}
            onChange={definirEmail}
            erreur={erreur?.champs.email}
            autoComplete="email"
          />
          <Champ
            libelle="Mot de passe"
            type="password"
            value={motDePasse}
            onChange={definirMotDePasse}
            erreur={erreur?.champs.motDePasse}
            aide={inscription ? 'Au moins 10 caractères.' : undefined}
            autoComplete={inscription ? 'new-password' : 'current-password'}
          />
          {erreur && Object.keys(erreur.champs).length === 0 && (
            <Message ton="alerte">{erreur.message}</Message>
          )}
          <Bouton type="submit" enCours={enCours}>
            {inscription ? 'Créer mon compte' : 'Me connecter'}
          </Bouton>
        </form>
        <p className={styles.bascule}>
          {inscription ? (
            <>
              Déjà un compte ? <Link to="/connexion">Se connecter</Link>
            </>
          ) : (
            <>
              Première visite ? <Link to="/inscription">Créer un compte</Link>
              <br />
              <Link to="/mot-de-passe-oublie">Mot de passe oublié ?</Link>
            </>
          )}
        </p>
      </Carte>
    </main>
  );
}
