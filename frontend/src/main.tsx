import '@fontsource/libre-caslon-text/400.css';
import '@fontsource/libre-caslon-text/400-italic.css';
import '@fontsource/libre-caslon-text/700.css';
import '@fontsource-variable/work-sans';
import '@fontsource-variable/inconsolata';
import './styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import RootShell from './shell/RootShell.tsx';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RootShell />
  </StrictMode>,
);
