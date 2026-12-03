import React, { useState } from 'react';
import { Modal, Notice } from './components';
import { Icon } from './icons';
import type { CreatedLoginAccount } from '../core/types';

/**
 * Ce qu'il faut transmettre à la personne dont le compte vient d'être créé avec son identifiant de connexion. Le mot de passe provisoire n'existe que dans cette fenêtre :
 * il n'est gardé ni par l'écran ni par le serveur, et la fenêtre ne se ferme que sur un geste explicite.
 */
export function IssuedLogin({ account, onClose }: { account: CreatedLoginAccount; onClose: () => void }) {
    const [copied, setCopied] = useState<boolean | null>(null);
    const password = account.temporaryPassword;
    const copy = () => { navigator.clipboard.writeText(password!).then(() => setCopied(true), () => setCopied(false)); };
    return <Modal title="Compte et identifiant créés" subtitle="Voici ce qu’il faut transmettre à la personne." onClose={onClose} locked>
        <div className="issued-login">
            <dl>
                <dt>Adresse de connexion</dt><dd>{account.username}</dd>
                {password && <><dt>Mot de passe provisoire</dt><dd><code data-testid="provisional-password">{password}</code>
                    {!!navigator.clipboard && <button type="button" className="btn small secondary" onClick={copy}><Icon name={copied ? 'check' : 'copy'} size={15}/> {copied ? 'Copié' : 'Copier le mot de passe'}</button>}</dd></>}
            </dl>
            {copied === false && <Notice tone="warning">La copie a été refusée par le navigateur : recopiez le mot de passe à la main.</Notice>}
            {password
                ? <Notice tone="warning">Ce mot de passe n’est montré qu’une fois et SNAE-PPD ne le conserve pas. Transmettez-le à la personne par un canal sûr : elle devra en choisir un autre à sa première connexion.</Notice>
                : <Notice tone="warning">Cette demande avait déjà été traitée : le mot de passe provisoire ne peut plus être affiché. La personne peut utiliser « Mot de passe oublié ? » sur la page de connexion.</Notice>}
        </div>
        <footer className="modal-footer"><button type="button" className="btn primary" onClick={onClose}>Terminer</button></footer>
    </Modal>;
}
