import React from 'react';
import { Badge, formatDate } from './components';
import { ListRow } from './CatalogList';
import { Icon } from './icons';
import { ResourceDetailsButton } from './ResourceDetails';
import { gapText, isoDay, repriseGaps, repriseWarnings } from '../core/heritageEntryList';
import type { HeritageReprise } from '../core/types';
import './HeritageEntryList.css';

/** La fiche dépliée d'un lot : tout ce qui manque, la date de clôture, et les gestes d'un lot encore ouvert. */
function RepriseFiche({ lot, canManage, onImport, onClose }: {
    lot: HeritageReprise; canManage: boolean; onImport: () => void; onClose: () => void;
}) {
    const gaps = repriseGaps(lot);
    return <section className="rep-fiche" aria-label="Fiche du lot">
        {lot.source && <p>{lot.source}</p>}
        <ul className="rep-gaps" aria-label="Ce qui reste à compléter">
            <li>{lot.biens} {lot.biens > 1 ? 'biens' : 'bien'}</li>
            {gaps.map(gap => <li key={gap.key}>{gapText(gap)}</li>)}
        </ul>
        {lot.clotureeLe && <p>Clôturé le {formatDate(lot.clotureeLe)}</p>}
        <div className="rep-actions">
            {canManage && lot.statut === 'OUVERTE' && <>
                <button type="button" className="btn small secondary" onClick={onImport}>Importer un registre</button>
                <button type="button" className="btn small secondary" onClick={onClose}>Clôturer le lot</button>
            </>}
            <ResourceDetailsButton resource="heritageReprise" id={lot.id} title={lot.libelle} />
        </div>
    </section>;
}

/** Une ligne de la liste des lots de reprise ; un clic déplie la fiche du lot. */
export function LotRow({ lot, open, canManage, onToggle, onImport, onClose }: {
    lot: HeritageReprise; open: boolean; canManage: boolean; onToggle: () => void; onImport: () => void; onClose: () => void;
}) {
    const view = {
        mark: <Icon name="archive" size={19} />, round: false, title: lot.libelle, warnings: repriseWarnings(lot),
        subline: <>{lot.dateReference && <>Registre du {isoDay(lot.dateReference)} · </>}{lot.biens} {lot.biens > 1 ? 'biens' : 'bien'}</>,
        side: <Badge value={lot.statut} />
    };
    return <ListRow view={view} onOpen={onToggle} expanded={open}>
        {open && <RepriseFiche lot={lot} canManage={canManage} onImport={onImport} onClose={onClose} />}
    </ListRow>;
}
