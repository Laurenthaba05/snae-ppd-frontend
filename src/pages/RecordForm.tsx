import React, { useState } from 'react';
import { useSession } from '../auth/session';
import { useWorkspace } from '../ui/workspace';
import { CommandDialog } from '../ui/CommandDialog';
import { Field, useResource, ErrorNotice } from '../ui/components';
import { ReferencePicker } from '../ui/ReferencePicker';
import { InstitutionChoice } from '../ui/InstitutionChoice';
import { CodeField } from '../ui/CodeField';
import { text, uuid } from '../core/validation';
import type { Dossier, ClassificationNode } from '../core/types';

const id = (x: string) => x.trim() ? uuid(x.trim()) : null;
/** Un choix obligatoire non fait se dit par son nom. */
const chosen = (x: string, message: string) => {
    if (!x.trim()) throw new Error(message);
    return uuid(x.trim());
};
const TIERS = ['PUBLIC', 'INTERNE', 'CONFIDENTIEL', 'SECRET'];

/** Créer un dossier, ou un sous-dossier quand `parent` est donné (les documents s'ajoutent par AddDocumentDialog). */
export function RecordForm({ parent, onClose, onCreated }: {
    /** Pour un sous-dossier : le dossier parent. L'institution, le service et la confidentialité minimale en découlent. */
    parent?: Dossier;
    onClose: () => void;
    onCreated: (data: { id: string }) => void;
}) {
    const { records, classification } = useSession();
    const { scope } = useWorkspace();
    const [reference, setReference] = useState('');
    const [title, setTitle] = useState('');
    const [institutionId, setInstitutionId] = useState(parent?.institutionId ?? scope.institutionId ?? '');
    const [departmentId, setDepartmentId] = useState(parent ? parent.departmentId ?? '' : scope.departmentId ?? '');
    const [classificationNodeId, setClassificationNodeId] = useState(parent?.classificationNodeId ?? '');
    const nodes = useResource<ClassificationNode[]>(
        signal => institutionId ? classification!.nodes(institutionId, signal) : Promise.resolve([]),
        'create-record-classification:' + institutionId);
    const [confidentiality, setConfidentiality] = useState<string>(parent?.confidentiality ?? 'INTERNE');
    const belowParent = (tier: string) => !!parent && TIERS.indexOf(tier) < TIERS.indexOf(parent.confidentiality);
    const [description, setDescription] = useState('');
    const [subject, setSubject] = useState('');
    const build = () => ({
        reference: text(reference, 150)!,
        institutionId: chosen(institutionId, 'Choisissez une institution.'),
        departmentId: id(departmentId),
        classificationNodeId: id(classificationNodeId),
        title: text(title, 500)!,
        description: text(description, 5000, false),
        confidentiality,
        subject: text(subject, 5000, false),
        parentId: parent?.id ?? null,
    });
    // la relecture montre les noms choisis, pas les identifiants envoyés
    const node = nodes.data?.find(candidate => candidate.id === classificationNodeId);
    const names = {
        ...(node ? { classificationNodeId: (node.code ? node.code + ' · ' : '') + node.libelle } : {}),
        ...(parent ? { parentId: parent.reference + ' · ' + parent.title } : {}),
    };
    return <CommandDialog names={names} title={parent ? 'Créer un sous-dossier' : 'Créer un dossier'}
        description="Création dans le périmètre autorisé, sans droit implicite." path="/dossiers" method="POST" api={records!}
        build={build} onClose={onClose} onSuccess={onCreated}>
        {parent && <p className="span2"><small>
            Sous-dossier de <strong>{parent.reference} · {parent.title}</strong> : il reste dans la même institution
            et le même service, et n’est jamais moins confidentiel que lui.
        </small></p>}
        <Field label="Titre *" wide><input value={title} onChange={e => setTitle(e.target.value)} required maxLength={500} /></Field>
        <CodeField kind="DOSSIER" institutionId={institutionId} departmentId={departmentId || null} parentId={parent?.id ?? null}
            classementId={classificationNodeId || null} value={reference} onChange={setReference}
            label="Cote ou référence *" maxLength={150} />
        <Field label="Institution *"><InstitutionChoice value={institutionId} disabled={!!parent} onChange={value => {
            setInstitutionId(value);
            setDepartmentId('');
            setClassificationNodeId('');
        }} /></Field>
        <Field label="Confidentialité"><select value={confidentiality} onChange={e => setConfidentiality(e.target.value)}>
            <option value="PUBLIC" disabled={belowParent('PUBLIC')}>Public</option>
            <option value="INTERNE" disabled={belowParent('INTERNE')}>Interne</option>
            <option value="CONFIDENTIEL" disabled={belowParent('CONFIDENTIEL')}>Confidentiel</option>
            <option value="SECRET" disabled={belowParent('SECRET')}>Secret</option>
        </select></Field>
        <details className="span2 form-more"><summary>Informations complémentaires</summary><div className="form-grid">
            <Field label="Département" hint="Optionnel.">
                <ReferencePicker kind="departments" label="Sélectionner un département" value={departmentId} disabled={!!parent}
                    onChange={setDepartmentId} scope={{ institutionId }} nullable />
            </Field>
            <Field label="Objet" wide hint="Optionnel.">
                <textarea value={subject} onChange={e => setSubject(e.target.value)} maxLength={5000} />
            </Field>
            <Field label="Rubrique du plan de classement" hint="Facultative ; le sous-dossier peut hériter du parent." wide>
                {nodes.error
                    ? <ErrorNotice error={nodes.error} onRetry={nodes.refresh} />
                    : <select aria-label="Rubrique du plan de classement" value={classificationNodeId}
                        onChange={e => setClassificationNodeId(e.target.value)} disabled={!institutionId || nodes.loading}>
                        <option value="">{parent ? 'Hériter du parent' : 'Aucun classement'}</option>
                        {nodes.data?.filter(n => n.statut === 'ACTIF' && (!n.institutionId || n.institutionId === institutionId))
                            .map(n => <option key={n.id} value={n.id}>{n.code ? n.code + ' · ' : ''}{n.libelle}</option>)}
                    </select>}
            </Field>
            <Field label="Description" wide hint="Optionnelle.">
                <textarea value={description} onChange={e => setDescription(e.target.value)} maxLength={5000} />
            </Field>
        </div></details>
    </CommandDialog>;
}
