import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { Application } from './Application';
import { FournisseurSession } from './session';
import './base.css';

createRoot(document.getElementById('racine')!).render(
  <StrictMode>
    <FournisseurSession>
      <BrowserRouter>
        <Application />
      </BrowserRouter>
    </FournisseurSession>
  </StrictMode>,
);
