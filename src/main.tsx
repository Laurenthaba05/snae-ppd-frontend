import React from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app';
import { captureScannerLink } from './core/scannerLink';
import './styles.css';
import './design/ocr-layout.css';
import './institutional.css';
import './archive-modules.css';
import './design/f3.css';
import './design/dashboard.css';
import './design/dashviz.css';
import './design/import.css';
import './design/scanning.css';
import './design/heritage.css';
import './design/archives.css';
import './design/portal.css';
import './design/intake.css';
import './design/permissions.css';
import './design/destruction.css';
import './design/records.css';
import './design/assistant.css';
import './design/modal-body.css';
import './design/a11y.css';
const root = document.getElementById('root');
if (!root)
    throw new Error('Point de montage introuvable.');
// le lien que le connecteur de scanner ouvre tout seul : son code est lu et retiré de l'adresse avant tout le reste
captureScannerLink(window, Date.now());
createRoot(root).render(<App />);
