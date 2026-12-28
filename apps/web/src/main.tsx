// First: zod's settings, before any schema runs.
import './zod-config';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// The font, tokens, then the reset; each component brings its own module.
import '@fontsource-variable/atkinson-hyperlegible-next';
import './styles/tokens.css';
import './styles/base.css';
import App from './App';
import { installErrorReporting } from './errors/report';

// First, so errors while the app starts are reported too.
installErrorReporting();

const root = document.getElementById('root');
if (!root) throw new Error('index.html has no #root element');

createRoot(root).render(
    <StrictMode>
        <App />
    </StrictMode>,
);
