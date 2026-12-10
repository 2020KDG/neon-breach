import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { glowCache } from './game/glowCache';
import { loadSave } from './game/save';
import './styles/index.css';

const initialSave = loadSave();
glowCache.setQuality(initialSave.settings.glowQuality);

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <App />
    </StrictMode>
  );
}
