import React from 'react';
import type { Catalog } from '../core/types';
import { DocumentName, EntityName } from './names';
import { formatDay, label as codeLabel, display } from '../core/format';
import { MODE_LABEL } from '../core/ocrIndexing';
import { formatDate } from './components';
import { fieldLabel } from '../core/fieldLabels';

const institutionTypes: Record<string, string> = {
    MINISTERE: 'Ministère', DIRECTION_GENERALE: 'Direction générale',
    ETABLISSEMENT_PUBLIC: 'Établissement public', COLLECTIVITE: 'Collectivité', AUTRE: 'Autre',
};
const hidden = new Set(['expectedVersion', 'expectedRoleVersion', 'idempotencyKey']);
// Un identifiant ne se montre jamais : les champs dont on sait le type se lisent par leur nom, les autres par un texte neutre.
const entityFields: Record<string, Catalog> = { institutionId: 'institutions', departmentId: 'departments', departementId: 'departments', successorId: 'departments', roleId: 'roles', utilisateurId: 'users', delegataireId: 'users' };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isId = (value: unknown) => typeof value === 'string' && UUID.test(value);
const idField = (field?: string) => !!field && field !== 'ssoId' && /Ids?$/.test(field);
// Les codes envoyés au serveur se lisent comme dans les formulaires. Seuls ces champs sont des codes : un « code » saisi par une personne reste tel quel.
const choices: Record<string, Record<string, string>> = {
    origin: { CREE: 'Créé', RECU: 'Reçu', IMPORTE: 'Importé', NUMERISE: 'Numérisé', VERSE: 'Versé' },
    scope: { NATIONAL: 'National', INSTITUTION: 'Institution', DEPARTEMENT: 'Département' },
    typeCompte: { USER: 'Personne', SERVICE: 'Compte technique' },
    status: { ACTIF: 'Actif', INACTIF: 'Inactif', SUSPENDU: 'Suspendu', ARCHIVE: 'Archivé' },
    mode: { ...MODE_LABEL, HERITE: 'Comme le niveau national' },
    typeInstitution: institutionTypes,
};
const dates = new Set(['documentDate', 'dateDebut', 'dateFin', 'from', 'to']);
function readable(value: unknown, field?: string): string {
    const text = String(value);
    if (!field) return text;
    if (choices[field]) return choices[field]![text] ?? display(text);
    if (field === 'confidentiality') return codeLabel('confidentiality', text);
    if (field === 'typeUnite') return codeLabel('unitType', text);
    if (dates.has(field)) return /^\d{4}-\d{2}-\d{2}$/.test(text) ? formatDay(text) : formatDate(text);
    return text;
}
function Value({ value, field, parent, names }: { value: unknown; field?: string; parent?: Catalog; names?: Names }) {
    if (value === null || value === undefined || value === '') return <span className="summary-empty">Non renseigné</span>;
    if (field && names?.[field] !== undefined) return <>{names[field]}</>;
    if (typeof value === 'boolean') return <>{value ? 'Oui' : 'Non'}</>;
    if (Array.isArray(value)) {
        if (value.length && idField(field) && value.every(isId)) return <>{value.length > 1 ? `${value.length} éléments sélectionnés` : '1 élément sélectionné'}</>;
        return value.length
            ? <ul className="summary-list">{value.map((item, i) => <li key={i}><Value value={item} field={field} parent={parent}/></li>)}</ul>
            : <span className="summary-empty">Aucun élément</span>;
    }
    if (typeof value === 'object') return <CommandSummary value={value} parent={parent}/>;
    if (idField(field) && isId(value)) {
        const kind = field === 'parentId' ? parent : entityFields[field!];
        if (kind) return <EntityName kind={kind} id={String(value)} fallback="Élément sélectionné"/>;
        if (field === 'documentId') return <DocumentName id={String(value)} fallback="Élément sélectionné"/>;
        return <>Élément sélectionné</>;
    }
    return <>{readable(value, field)}</>;
}
/** Ce que le formulaire sait nommer et pas ce résumé : champ → texte à montrer à la place de la valeur envoyée. */
export type Names = Record<string, React.ReactNode>;
/** `parent` : le type de ce que désigne `parentId` dans cette commande (un département pour un département) ; sans lui, un parent se lit « Élément sélectionné ». */
export function CommandSummary({ value, parent, names }: { value: unknown; parent?: Catalog; names?: Names }) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return <Value value={value} parent={parent}/>;
    const entries = Object.entries(value).filter(([key, v]) => !hidden.has(key) && v !== undefined);
    return entries.length ? <dl className="command-summary">{entries.map(([key, v]) =>
        <div className="command-summary-row" key={key}><dt>{key === 'nom' && 'prenom' in value ? 'Nom' : fieldLabel(key)}</dt><dd><Value value={v} field={key} parent={parent} names={names}/></dd></div>
    )}</dl> : <p>Cette action est prête à être confirmée.</p>;
}
