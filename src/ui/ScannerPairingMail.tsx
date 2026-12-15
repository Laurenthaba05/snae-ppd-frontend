import React from 'react';
import type { MailDelivery } from '../api/acquisition';

export interface MailedCode { to: string; delivery: MailDelivery }

/**
 * Sous les champs de connexion : à quelle adresse part le code quand on clique sur « Obtenir le code », puis où il a été envoyé.
 * L'adresse est celle du compte connecté ; elle n'est ni saisie ni modifiable ici. Quand le connecteur n'a qu'un récepteur de
 * courrier local (développement), l'écran le dit : le code n'arrivera dans aucune vraie boîte.
 */
export function PairingMailNote({ email, mailed }: { email: string; mailed: MailedCode | null }) {
    if (mailed?.delivery === 'local') {
        return <p className="scanner-mailed scanner-mailed-local" role="status">
            Code déposé dans le récepteur de courriel de développement pour <strong translate="no">{mailed.to}</strong>. Il n’arrivera
            pas dans votre vraie boîte e-mail : lisez le code dans la fenêtre du connecteur.
        </p>;
    }
    if (mailed) {
        return <p className="scanner-mailed" role="status">
            Code envoyé à <strong translate="no">{mailed.to}</strong>. Ouvrez votre boîte e-mail, copiez le code et collez-le dans le champ
            « Code de jumelage temporaire ». Il est valable huit heures au plus.
        </p>;
    }
    return email
        ? <p className="scanner-mail-hint">
            Le bouton « Obtenir le code » envoie le code à votre adresse e-mail : <strong translate="no">{email}</strong>
        </p>
        : <p className="scanner-mail-hint">Votre compte n’a pas d’adresse e-mail : lisez le code dans la fenêtre du connecteur.</p>;
}
