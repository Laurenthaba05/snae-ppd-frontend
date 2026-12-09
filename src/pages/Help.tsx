import React from 'react';
import { PageHead, Notice } from '../ui/components';
import { Glossary, HowToCards } from '../ui/HowToCards';
import { ResourceDetailsButton } from '../ui/ResourceDetails';

/** L'aide : les gestes de tous les jours d'abord, les mots courants ensuite ; ce qui sert à l'assistance technique reste replié. */
export function HelpPage({ canGo }: { canGo?: (route: string) => boolean }) {
    return <>
        <PageHead eyebrow="AIDE" title="Aide : comment faire" description="Les gestes de tous les jours, pas à pas." />
        <HowToCards canGo={canGo} />
        <section className="panel prose">
            <h2>Les mots courants</h2>
            <Glossary />
        </section>
        <details className="panel prose help-more">
            <summary>Pour l’assistance technique</summary>
            <h2>Comprendre les réponses du serveur</h2>
            <dl>
                <dt>Session absente ou expirée (401)</dt>
                <dd>
                    Reconnectez-vous.
                </dd>
                <dt>Accès refusé ou introuvable (403, 404)</dt>
                <dd>
                    Vérifiez vos droits et votre périmètre. Certains refus s’affichent volontairement comme « introuvable ».
                </dd>
                <dt>Conflit (409)</dt>
                <dd>
                    Relisez la fiche : elle a peut-être été modifiée par quelqu’un d’autre. Rechargez-la avant de recommencer.
                </dd>
                <dt>Règle de gestion (422)</dt>
                <dd>
                    Le serveur refuse l’action. Exemple : vous ne pouvez pas approuver votre propre demande.
                </dd>
                <dt>Erreur de réseau pendant un enregistrement</dt>
                <dd>
                    Le résultat peut être incertain : vérifiez avant de recommencer. Le formulaire garde sa clé pour rejouer exactement la
                    même demande.
                </dd>
            </dl>
            <h2>Rattachements et délégations</h2>
            <p>
                Le rattachement se modifie depuis la fiche d’un utilisateur, par une autre autorité centrale. Une délégation se crée
                depuis vos attributions directes, dans Mon profil : le rôle doit être métier, sa portée est conservée et la période
                est limitée à 90 jours. Ces actions restent soumises aux contrôles du serveur.
            </p>
            <h2>Connexion</h2>
            <p>
                La création et la récupération des comptes se font auprès du fournisseur d’identité. La session reste dans la page :
                un rechargement complet peut demander une nouvelle connexion.
            </p>
            <ResourceDetailsButton resource="systemStatus" label="Consulter l’état du service" />
        </details>
        <details className="panel prose help-more">
            <summary>À propos de cette version</summary>
            <h2>Identité visuelle</h2>
            <p>
                Cette interface reprend les couleurs nationales et un en-tête républicain. Elle ne constitue pas une charte graphique
                officielle homologuée. Aucun sceau, armoirie ou logo de ministère non fourni n’a été inventé. Le symbole d’archives
                est propre au projet ; son adoption doit être validée institutionnellement.
            </p>
            <h2>Sécurité et limites</h2>
            <p>
                Les boutons et menus facilitent l’utilisation ; ils n’accordent aucun droit. Le serveur reste responsable des
                contrôles, y compris après révocation. Les faiblesses constatées par l’audit intermodules doivent être corrigées avant
                une ouverture aux archives réelles. Un déploiement institutionnel exige aussi CSP, HTTPS, recette SSO, tests de
                non-régression et supervision.
            </p>
        </details>
        <Notice tone="warning">
            La démonstration utilise des règles simplifiées et des données fictives : elle ne teste ni PostgreSQL, ni les
            transactions, ni la sécurité du vrai serveur.
        </Notice>
    </>;
}
