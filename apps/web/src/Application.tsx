import { Navigate, Route, Routes } from 'react-router-dom';
import { Cadre } from './Cadre';
import { Accueil } from './pages/Accueil';
import { Connexion } from './pages/Connexion';
import { Demarrage } from './pages/Demarrage';
import { FicheSalarie } from './pages/FicheSalarie';
import { MotDePasse } from './pages/MotDePasse';
import { PaieMois } from './pages/PaieMois';
import { Salaries } from './pages/Salaries';
import { ReglagesStructure } from './pages/ReglagesStructure';
import { useSession } from './session';
import { Chargement } from './ui/ui';

/** Aiguillage principal : visiteur, compte sans structure (démarrage guidé), ou application. */
export function Application() {
  const { moi } = useSession();

  if (moi === undefined) return <Chargement />;

  if (moi === null) {
    return (
      <Routes>
        <Route path="/connexion" element={<Connexion mode="connexion" />} />
        <Route path="/inscription" element={<Connexion mode="inscription" />} />
        <Route path="/mot-de-passe-oublie" element={<MotDePasse />} />
        <Route path="/reinitialisation" element={<MotDePasse />} />
        <Route path="*" element={<Navigate to="/connexion" replace />} />
      </Routes>
    );
  }

  if (moi.structure === null) return <Demarrage />;

  return (
    <Routes>
      <Route element={<Cadre />}>
        <Route index element={<Accueil />} />
        <Route path="salaries" element={<Salaries />} />
        <Route path="salaries/nouveau" element={<FicheSalarie />} />
        <Route path="salaries/:id" element={<FicheSalarie />} />
        <Route path="paies/:periode" element={<PaieMois />} />
        <Route path="structure" element={<ReglagesStructure />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
