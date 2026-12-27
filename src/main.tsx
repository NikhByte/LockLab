import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { openLabFromAddress } from './lib/useSharedLab.ts';
import './index.css';

const linkBrokenAtStart = openLabFromAddress();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App linkBrokenAtStart={linkBrokenAtStart} />
  </StrictMode>,
);
