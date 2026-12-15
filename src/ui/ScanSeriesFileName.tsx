import React from 'react';
import { cleanFileName, pdfFileName } from '../core/fileName';

/**
 * Le nom du fichier enregistré pour un seul document : à écrire, ou laissé vide pour reprendre le titre.
 * Il montre toujours le nom qui sera vraiment enregistré, car le serveur ne le change plus après l'envoi.
 */
export function ScanSeriesFileName({ title, value, onChange }: { title: string; value: string; onChange: (value: string) => void }) {
    return <label className="field span2">
        <span>Nom du fichier (facultatif)</span>
        <input value={value} maxLength={150} placeholder={cleanFileName(title) || 'Nom du fichier'}
            onChange={event => onChange(event.target.value)} />
        <small className="series-file-name">
            <span><span>Enregistré sous :</span> <strong translate="no">{pdfFileName(title, value)}</strong></span>
            <span>Le nom ne change plus après l’envoi.</span>
        </small>
    </label>;
}
