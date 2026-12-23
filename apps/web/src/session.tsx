import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { Moi } from '@openpayfit/api/contrats';
import { api, ErreurRequete } from './api';

interface Session {
  /** undefined : chargement en cours ; null : personne n'est connecté. */
  moi: Moi | null | undefined;
  definir: (moi: Moi | null) => void;
  deconnecter: () => Promise<void>;
}

const Contexte = createContext<Session | null>(null);

export function FournisseurSession({ children }: { children: ReactNode }) {
  const [moi, definir] = useState<Moi | null | undefined>(undefined);

  useEffect(() => {
    api
      .moi()
      .then(definir)
      .catch((erreur: unknown) => {
        if (!(erreur instanceof ErreurRequete) || erreur.statut !== 401) console.error(erreur);
        definir(null);
      });
  }, []);

  const deconnecter = useCallback(async () => {
    await api.deconnecter();
    definir(null);
  }, []);

  const valeur = useMemo(() => ({ moi, definir, deconnecter }), [moi, deconnecter]);
  return <Contexte.Provider value={valeur}>{children}</Contexte.Provider>;
}

export function useSession(): Session {
  const session = useContext(Contexte);
  if (!session) throw new Error('useSession doit être utilisé sous FournisseurSession.');
  return session;
}
