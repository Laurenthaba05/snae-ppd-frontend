import React from 'react';

/**
 * Sous les champs de connexion : à quelle adresse part le code quand on clique sur « Obtenir le code », puis où il a été envoyé.
 * L'adresse est celle du compte connecté ; elle n'est ni saisie ni modifiable ici.
 */
export function PairingMailNote({ email, mailedTo }: { email: string; mailedTo: string | null }) {
    if (mailedTo) {
        return <p className="scanner-mailed" role="status">
            Code envoyé à <strong translate="no">{mailedTo}</strong>. Ouvrez votre boîte e-mail, copiez le code et collez-le dans le champ
            « Code de jumelage temporaire ». Il est valable huit heures au plus.
        </p>;
    }
    return email
        ? <p className="scanner-mail-hint">
            Le bouton « Obtenir le code » envoie le code à votre adresse e-mail : <strong translate="no">{email}</strong>
        </p>
        : <p className="scanner-mail-hint">Votre compte n’a pas d’adresse e-mail : lisez le code dans la fenêtre du connecteur.</p>;
}
