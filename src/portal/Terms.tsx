import React from 'react';
import { Busy, Empty, ErrorNotice, useResource } from '../ui/components';
import { usePortal } from './context';

/**
 * Le texte est celui de l'institution, fourni par le serveur : il s'affiche tel quel (jamais interprété comme du HTML). Les blocs séparés par une ligne vide sont
 * des paragraphes ; un bloc d'une ligne qui commence par « ## » est un intertitre.
 */
function Blocks({ text }: { text: string }) {
    const blocks = text.replace(/\r\n/g, '\n').split(/\n{2,}/).map(block => block.trim()).filter(Boolean);
    return <>{blocks.map((block, index) => block.startsWith('#') && !block.includes('\n')
        ? <h2 key={index}>{block.replace(/^#+\s*/, '')}</h2>
        : <p key={index}>{block}</p>)}</>;
}

export function TermsPage() {
    const { api } = usePortal();
    const terms = useResource(signal => api.termsVersion(signal), 'terms');
    return <div className="portal-page">
        <h1>Conditions d’utilisation</h1>
        {terms.loading ? <Busy /> : terms.error ? <ErrorNotice error={terms.error} onRetry={terms.refresh} />
            : terms.data?.text
                ? <article className="portal-terms" translate="no"><p className="portal-meta">Version {terms.data.version}</p><Blocks text={terms.data.text} /></article>
                : <Empty icon="document" title="Texte non publié" description="L’institution n’a pas encore publié les conditions d’utilisation du portail." />}
    </div>;
}
