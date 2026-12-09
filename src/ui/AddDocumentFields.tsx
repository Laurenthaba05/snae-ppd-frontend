import React, { useEffect, useRef, useState } from 'react';
import { useSession } from '../auth/session';
import { defaultType, titleFromFile, type AddForm } from '../core/addDocument';
import { formatBytes } from '../core/format';
import { can } from '../core/policy';
import type { ClassificationNode } from '../core/types';
import { ArchiveRecordPicker } from './ArchiveRecordPicker';
import { classificationLabel, usableClassification } from './DocumentClassification';
import { CodeField } from './CodeField';
import { CreateDocumentTypeDialog } from './CreateDocumentTypeDialog';
import { ErrorNotice, Field, useResource } from './components';
import { Icon } from './icons';
import { InstitutionChoice } from './InstitutionChoice';
import { rememberedDocumentType } from './lastDocumentType';
import { ReferencePicker } from './ReferencePicker';
import { useWorkspace } from './workspace';

export type SetField = <K extends keyof AddForm>(field: K, value: AddForm[K]) => void;

const FILE_HINT = 'Texte, image, son ou vidéo : tous les formats sont acceptés. Facultatif : un document peut être créé sans fichier.';

/**
 * Les champs de l'ajout d'un document : l'essentiel d'abord (le fichier, le titre, le type, la référence), le reste sous
 * « Informations complémentaires ». Le fichier propose le titre, le type pris la dernière fois est repris, la référence suivante
 * est proposée d'elle-même.
 */
export function AddDocumentFields({ form, set, file, onFile, validate, onValidate, mayValidate, disabled }: {
    form: AddForm;
    set: SetField;
    file: File | null;
    onFile: (file: File | null) => void;
    validate: boolean;
    onValidate: (value: boolean) => void;
    /** La personne a le droit de valider le fichier : la case est proposée. */
    mayValidate: boolean;
    disabled: boolean;
}) {
    const { me, records, classification } = useSession();
    const { scope } = useWorkspace();
    const [creatingType, setCreatingType] = useState(false);
    const proposedTitle = useRef('');
    const types = useResource(signal => records!.documentTypes(signal), 'add-document-types');
    const nodes = useResource<ClassificationNode[]>(
        signal => form.institutionId ? classification!.nodes(form.institutionId, signal) : Promise.resolve([]),
        'add-document-nodes:' + form.institutionId);
    // le type pris la dernière fois est proposé une seule fois : la personne reste libre de le changer
    const defaulted = useRef(false);
    useEffect(() => {
        if (defaulted.current || !types.data) return;
        defaulted.current = true;
        if (!form.typeDocumentId) set('typeDocumentId', defaultType(types.data, rememberedDocumentType()));
    }, [types.data, form.typeDocumentId, set]);
    const chooseFile = (picked: File | null) => {
        onFile(picked);
        const proposal = picked ? titleFromFile(picked.name) : '';
        // un titre saisi par la personne n'est jamais remplacé
        if (!form.title.trim() || form.title === proposedTitle.current) {
            set('title', proposal);
            proposedTitle.current = proposal;
        }
    };
    const typed = (field: 'title' | 'documentDate') => ({
        value: form[field], disabled, onChange: (event: React.ChangeEvent<HTMLInputElement>) => set(field, event.target.value),
    });
    const choose = (field: 'confidentiality' | 'origin' | 'typeDocumentId' | 'classificationNodeId') => ({
        value: form[field], onChange: (event: React.ChangeEvent<HTMLSelectElement>) => set(field, event.target.value),
    });
    const institution = <Field label="Institution *">
        <InstitutionChoice value={form.institutionId} disabled={disabled} onChange={value => {
            set('institutionId', value);
            set('departmentId', '');
            set('classificationNodeId', '');
            set('dossierId', '');
        }} />
    </Field>;
    return <>
        <Field label="Fichier" wide hint={file ? 'Sélectionné : ' + file.name + ' (' + formatBytes(file.size) + ')' : FILE_HINT}>
            <input type="file" disabled={disabled} onChange={event => chooseFile(event.target.files?.[0] ?? null)} />
        </Field>
        <Field label="Titre *" wide><input {...typed('title')} maxLength={500} /></Field>
        <Field label="Type de document *"><div className="input-icon">
            <select {...choose('typeDocumentId')} disabled={disabled || types.loading}>
                <option value="">{types.loading ? 'Chargement…' : 'Choisir un type'}</option>
                {types.data?.map(type => <option key={type.id} value={type.id}>{type.label}</option>)}
            </select>
            {can(me, 'TYPE_DOCUMENT_MANAGE', {}) && <button type="button" className="icon-btn" aria-label="Créer un type de document"
                onClick={() => setCreatingType(true)}><Icon name="plus" size={16} /></button>}
        </div></Field>
        {!!types.error && <ErrorNotice error={types.error} onRetry={types.refresh} />}
        <CodeField kind="DOCUMENT" institutionId={form.institutionId} departmentId={form.departmentId || null}
            parentId={form.dossierId || null} classementId={form.classificationNodeId || null} value={form.reference}
            onChange={value => set('reference', value)} label="Cote ou référence *" maxLength={150} disabled={disabled} autoPropose />
        {!scope.institutionId && institution}
        <Field label="Dossier" hint="Optionnel, limité aux dossiers de l’institution choisie.">
            <ArchiveRecordPicker kind="dossiers" institution={form.institutionId} department={form.departmentId || null}
                value={form.dossierId || null} onChange={value => set('dossierId', value || '')}
                disabled={disabled || !form.institutionId} />
        </Field>
        <Field label="Confidentialité">
            <select {...choose('confidentiality')} disabled={disabled}>
                <option value="PUBLIC">Public</option>
                <option value="INTERNE">Interne</option>
                <option value="CONFIDENTIEL">Confidentiel</option>
                <option value="SECRET">Secret</option>
            </select>
        </Field>
        {file && mayValidate && <label className="span2 add-validate">
            <input type="checkbox" checked={validate} disabled={disabled} onChange={event => onValidate(event.target.checked)} />
            <span>Valider le fichier tout de suite : je confirme que c’est le bon fichier.</span>
        </label>}
        <details className="span2 form-more"><summary>Informations complémentaires</summary><div className="form-grid">
            {!!scope.institutionId && institution}
            <Field label="Département" hint="Optionnel.">
                <ReferencePicker kind="departments" label="Sélectionner un département" value={form.departmentId} disabled={disabled}
                    nullable scope={{ institutionId: form.institutionId }}
                    onChange={value => { set('departmentId', value); set('dossierId', ''); }} />
            </Field>
            <Field label="Origine">
                <select {...choose('origin')} disabled={disabled}>
                    <option value="CREE">Créé</option>
                    <option value="RECU">Reçu</option>
                    <option value="IMPORTE">Importé</option>
                    <option value="NUMERISE">Numérisé</option>
                    <option value="VERSE">Versé</option>
                </select>
            </Field>
            <Field label="Date du document" hint="Optionnelle."><input type="date" {...typed('documentDate')} /></Field>
            <Field label="Rubrique du plan de classement" wide
                hint="Facultative ici : elle sera demandée au moment de terminer si elle manque.">
                {nodes.error
                    ? <ErrorNotice error={nodes.error} onRetry={nodes.refresh} />
                    : <select aria-label="Rubrique du plan de classement" {...choose('classificationNodeId')}
                        disabled={disabled || !form.institutionId || nodes.loading}>
                        <option value="">Aucun classement</option>
                        {nodes.data?.filter(node => usableClassification(node, form.institutionId))
                            .map(node => <option key={node.id} value={node.id}>{classificationLabel(node)}</option>)}
                    </select>}
            </Field>
            <Field label="Description" wide hint="Optionnelle.">
                <textarea value={form.description} maxLength={5000} disabled={disabled}
                    onChange={event => set('description', event.target.value)} />
            </Field>
        </div></details>
        {creatingType && <CreateDocumentTypeDialog onClose={() => setCreatingType(false)}
            onCreated={type => { types.refresh(); set('typeDocumentId', type.id); }} />}
    </>;
}
