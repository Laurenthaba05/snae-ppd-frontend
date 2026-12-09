import React from 'react';
import { formatBytes } from '../core/format';

/** Tant que des octets partent : la part envoyée. Ensuite le serveur contrôle et enregistre, sans qu'il puisse dire où il en est. */
export function UploadProgressBar({ sent, total }: { sent: number; total: number }) {
    if (sent < total) {
        const percent = Math.floor(sent / total * 100);
        return <div className="upload-progress">
            <progress max={total} value={sent} aria-label="Envoi du fichier" />
            <p><strong>{percent} %</strong> · {formatBytes(sent)} / {formatBytes(total)}</p>
        </div>;
    }
    return <div className="upload-progress">
        <progress aria-label="Contrôle du fichier" />
        <p role="status">Fichier envoyé. Contrôle antivirus et enregistrement en cours : ne fermez pas cette page.</p>
    </div>;
}
