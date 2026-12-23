import { Logo } from '../Cadre';
import { useSession } from '../session';
import { Carte } from '../ui/ui';
import { FormulaireStructure } from './FormulaireStructure';
import styles from './Demarrage.module.css';

/** Premier écran après l'inscription : on ne peut rien faire sans structure. */
export function Demarrage() {
  const { moi, deconnecter } = useSession();
  const prenom = moi?.utilisateur.nom.split(' ')[0];

  return (
    <main className={styles.page}>
      <header>
        <Logo />
        <button type="button" onClick={() => void deconnecter()}>
          Se déconnecter
        </button>
      </header>
      <p className={styles.etape}>Étape 1 sur 2</p>
      <h1>Bienvenue {prenom} ! Présentez-nous votre structure.</h1>
      <p className={styles.intro}>
        Comptez cinq minutes, avec votre avis Sirene et votre notification de taux accidents du
        travail sous la main. Tout reste modifiable ensuite.
      </p>
      <Carte>
        <FormulaireStructure libelleAction="Continuer" />
      </Carte>
    </main>
  );
}
