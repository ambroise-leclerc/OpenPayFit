import { NavLink, Outlet } from 'react-router-dom';
import { useSession } from './session';
import styles from './Cadre.module.css';

export function Logo() {
  return (
    <span className={styles.logo}>
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="8" fill="currentColor" />
        <path
          d="M9 21.500V10h5.600c2.900 0 4.700 1.600 4.700 4.100s-1.800 4.100-4.700 4.100H12v3.300zm3-5.800h2.300c1.200 0 1.900-.6 1.900-1.600s-.700-1.600-1.900-1.600H12z"
          fill="#fff"
        />
        <circle cx="23" cy="20.500" r="1.800" fill="#f2b84b" />
      </svg>
      OpenPayFit
    </span>
  );
}

export function Cadre() {
  const { moi, deconnecter } = useSession();
  const lien = ({ isActive }: { isActive: boolean }) => (isActive ? styles.actif : undefined);

  return (
    <>
      <a href="#contenu" className={styles.evitement}>
        Aller au contenu
      </a>
      <header className={styles.bandeau}>
        <div className={styles.interieur}>
          <Logo />
          <nav aria-label="Navigation principale">
            <NavLink to="/" end className={lien}>
              Accueil
            </NavLink>
            <NavLink to="/salaries" className={lien}>
              Salariés
            </NavLink>
            <NavLink to="/structure" className={lien}>
              Structure
            </NavLink>
          </nav>
          <div className={styles.compte}>
            <span>{moi?.structure?.raisonSociale}</span>
            <button type="button" onClick={() => void deconnecter()}>
              Se déconnecter
            </button>
          </div>
        </div>
      </header>
      <main id="contenu" className={styles.contenu}>
        <Outlet />
      </main>
    </>
  );
}
