import React from 'react';

/** Les morceaux de la ligne grise d'une liste, séparés par un point médian ; chacun reste un texte à part, pour se traduire seul. */
export function Dotted({ parts }: { parts: React.ReactNode[] }) {
    return <>{parts.filter(Boolean).map((part, index) => <React.Fragment key={index}>{index > 0 && ' · '}{part}</React.Fragment>)}</>;
}
