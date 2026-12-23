import { useCallback, useEffect, useState } from 'react';
import { ErreurRequete } from './api';

interface Etat<T> {
  donnees: T | undefined;
  erreur: string | null;
}

/** Charge une ressource à l'affichage ; `recharger` la relit, `remplacer` la met à jour sur place. */
export function useDonnees<T>(charger: () => Promise<T>, cle: string) {
  const [etat, definirEtat] = useState<Etat<T>>({ donnees: undefined, erreur: null });
  const [version, definirVersion] = useState(0);

  useEffect(() => {
    let actif = true;
    charger()
      .then((donnees) => actif && definirEtat({ donnees, erreur: null }))
      .catch((cause: unknown) => {
        if (!actif) return;
        const message = cause instanceof ErreurRequete ? cause.message : 'Erreur inattendue.';
        definirEtat({ donnees: undefined, erreur: message });
      });
    return () => {
      actif = false;
    };
    // `charger` est recréée à chaque rendu : la clé décrit ce qui est chargé.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cle, version]);

  const recharger = useCallback(() => definirVersion((v) => v + 1), []);
  const remplacer = useCallback((donnees: T) => definirEtat({ donnees, erreur: null }), []);
  return { ...etat, recharger, remplacer };
}
