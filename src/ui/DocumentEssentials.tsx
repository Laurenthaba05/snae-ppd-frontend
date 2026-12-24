import React from 'react';
import { formatDay } from '../core/format';
import type { RecordDocument } from '../core/types';
import { DocumentFunctionRow } from './DocumentFunctions';
import { EntityName } from './names';
import { ClassificationName, DocumentTypeName, DossierLink } from './RecordInfo';

/** Les champs montrés ici ne sont pas répétés dans « Description et contexte ». */
export const ESSENTIAL_FIELDS = ['Institution', 'Département', 'Classement', 'Type documentaire', 'Dossier'];

/** Ce qu'on veut savoir d'un document sans rien déplier : sa nature, sa date, où il est rangé, qui le détient. */
export function DocumentEssentials({ document: d }: { document: RecordDocument }) {
    const rows: Array<[string, React.ReactNode]> = [['Type documentaire', <DocumentTypeName id={d.typeDocumentId} />]];
    if (d.documentDate) rows.push(['Date du document', formatDay(d.documentDate)]);
    rows.push(['Dossier', d.dossierId ? <DossierLink id={d.dossierId} /> : 'Dans aucun dossier']);
    rows.push(['Classement', d.classificationNodeId
        ? <ClassificationName id={d.classificationNodeId} institutionId={d.institutionId} /> : 'Non classé']);
    rows.push(['Institution', <EntityName kind="institutions" id={d.institutionId} />]);
    if (d.departmentId) rows.push(['Département', <EntityName kind="departments" id={d.departmentId} />]);
    return <section className="panel document-essentials" aria-label="L’essentiel">
        <div className="section-heading"><h3>L’essentiel</h3></div>
        <dl>{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
            <DocumentFunctionRow document={d} /></dl>
    </section>;
}
