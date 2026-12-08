import { Notice, formatDate } from './components';
import { EntityName } from './names';

/** En tête d'un document versé : qui le gère désormais, et pourquoi certains boutons ont disparu pour le service versant. */
export function DocumentHolderNotice({ holderId, transferredAt, manages }: {
    holderId: string;
    transferredAt?: string | null;
    manages: boolean;
}) {
    return <Notice>
        <strong>Document remis aux archives.</strong> Institution détentrice : <EntityName kind="institutions" id={holderId} />
        {transferredAt ? <> · Remis le {formatDate(transferredAt)}</> : null}.{' '}
        {manages ? 'Votre institution le gère.' : 'Vous le consultez ; les modifications reviennent à cette institution.'}
    </Notice>;
}
