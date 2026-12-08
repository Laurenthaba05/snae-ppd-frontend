import React, { useRef, useState } from 'react';
import { useSession } from '../auth/session';
import { parsePlanTable, planTemplate, type KnownNode, type KnownPlan, type PlanRow } from '../core/classificationImport';
import { errorText } from '../core/errors';
import { buildXlsx, downloadBytes, readSpreadsheet } from '../core/spreadsheet';
import type { ClassificationNode } from '../core/types';
import { Modal, Notice } from './components';
import { Icon } from './icons';

type Stage = 'choose' | 'preview' | 'running' | 'done';
interface Outcome { ok: boolean; message?: string }

/** Les codes du périmètre où l'on importe, et les codes nationaux qui peuvent aussi servir de parent. */
function knownPlan(nodes: readonly ClassificationNode[], institutionId: string | null): KnownPlan {
    const same = new Map<string, KnownNode>();
    const inherited = new Map<string, KnownNode>();
    for (const node of nodes) {
        if (!node.code) continue;
        const target = node.institutionId === institutionId ? same : node.institutionId === null ? inherited : null;
        target?.set(node.code.toLocaleUpperCase('fr'), { id: node.id, libelle: node.libelle });
    }
    return { same, inherited };
}

const CONTROL: Record<PlanRow['status'], string> = { create: 'À créer', present: 'Déjà présente', error: 'Écartée' };

/** « Importer un plan » : vérifier le tableur ligne par ligne, puis créer les rubriques, les parents d'abord. */
export function ClassificationImport({ nodes, institutionId, onClose, onDone }: {
    nodes: ClassificationNode[];
    institutionId: string | null;
    onClose: () => void;
    onDone: () => void;
}) {
    const { classification } = useSession();
    const [stage, setStage] = useState<Stage>('choose');
    const [rows, setRows] = useState<PlanRow[]>([]);
    const [order, setOrder] = useState<number[]>([]);
    const [problem, setProblem] = useState('');
    const [outcomes, setOutcomes] = useState<Record<number, Outcome>>({});
    const stopped = useRef(false);
    const created = useRef(new Map<number, string>());
    const planned = rows.filter(row => row.body);
    const count = (status: PlanRow['status']) => rows.filter(row => row.status === status).length;
    const done = planned.filter(row => outcomes[row.line]?.ok).length;
    const failed = planned.filter(row => outcomes[row.line]?.ok === false).length;

    const load = async (file: File | undefined) => {
        if (!file) return;
        setProblem('');
        try {
            const parsed = parsePlanTable(await readSpreadsheet(file), knownPlan(nodes, institutionId));
            if (parsed.fatal) {
                setProblem(parsed.fatal);
                return;
            }
            created.current = new Map();
            setOutcomes({});
            setRows(parsed.rows);
            setOrder(parsed.order);
            setStage('preview');
        } catch (failure) {
            setProblem(errorText(failure, 'Lecture du fichier impossible.'));
        }
    };

    const run = async () => {
        stopped.current = false;
        setStage('running');
        const byLine = new Map(rows.map(row => [row.line, row]));
        for (const line of order) {
            const row = byLine.get(line);
            if (stopped.current) break;
            if (!row?.body || outcomes[line]?.ok) continue;
            const record = (outcome: Outcome) => setOutcomes(current => ({ ...current, [line]: outcome }));
            const parentId = row.parent?.kind === 'existing' ? row.parent.id
                : row.parent?.kind === 'file' ? created.current.get(row.parent.line) : null;
            if (parentId === undefined) {
                record({ ok: false, message: 'Non créée : sa rubrique parente n’a pas été créée.' });
                continue;
            }
            try {
                const node = await classification!.createNode({ ...row.body, parentId, institutionId }, crypto.randomUUID());
                created.current.set(line, node.id);
                record({ ok: true });
            } catch (failure) {
                record({ ok: false, message: errorText(failure, 'Erreur inattendue.') });
            }
        }
        setStage('done');
        onDone();
    };

    const resultOf = (row: PlanRow): string => {
        if (!row.body) return row.messages.join(' ');
        const outcome = outcomes[row.line];
        if (outcome) return outcome.ok ? 'Créée' : outcome.message ?? 'Échec';
        return stage === 'preview' ? CONTROL.create : stage === 'running' ? 'En attente…' : 'Non traitée';
    };
    const report = () => downloadBytes(buildXlsx([{
        name: 'Rapport',
        widths: [8, 18, 50, 18, 70],
        rows: [['Ligne', 'Code', 'Intitulé', 'Code du parent', 'Résultat'],
            ...rows.map(row => [String(row.line), row.code, row.libelle, row.parentCode, resultOf(row)])]
    }]), 'rapport-import-plan.xlsx');

    return <Modal title="Importer un plan de classement" onClose={() => { if (stage !== 'running') onClose(); }}
        locked={stage === 'running'} saved={stage === 'done'} wide>
        <div className="imp">
            {stage === 'choose' && <ChooseFile onFile={load}/>}
            {problem && <Notice tone="warning">{problem}</Notice>}
            {stage !== 'choose' && <>
                <div className="imp-summary" role="status" aria-live="polite">
                    <span className="imp-count ok"><b>{planned.length}</b> à créer</span>
                    {count('present') > 0 && <span className="imp-count warn"><b>{count('present')}</b> déjà présentes</span>}
                    {count('error') > 0 && <span className="imp-count bad"><b>{count('error')}</b> écartées</span>}
                    {stage !== 'preview' && <span className="imp-count ok"><b>{done}</b> créées</span>}
                    {failed > 0 && <span className="imp-count bad"><b>{failed}</b> en échec</span>}
                </div>
                <div className="table-scroll imp-table"><table>
                    <thead><tr><th>Ligne</th><th>Code</th><th>Intitulé</th><th>Parent</th><th>Contrôle</th></tr></thead>
                    <tbody>{rows.map(row => <tr key={row.line} className={row.status === 'error' ? 'imp-bad' : ''}>
                        <td>{row.line}</td>
                        <td><code>{row.code}</code></td>
                        <td>{row.libelle}</td>
                        <td>{row.parentCode || '—'}</td>
                        <td>{resultOf(row)}</td>
                    </tr>)}</tbody>
                </table></div>
            </>}
        </div>
        <footer className="modal-footer">
            {stage === 'choose' && <button type="button" className="btn secondary" onClick={onClose}>Annuler</button>}
            {stage === 'preview' && <>
                <button type="button" className="btn secondary" onClick={() => setStage('choose')}>Choisir un autre fichier</button>
                <button type="button" className="btn primary" disabled={!planned.length} onClick={() => void run()}>
                    <Icon name="check" size={17}/>Créer les rubriques
                </button>
            </>}
            {stage === 'running' && <button type="button" className="btn secondary" onClick={() => { stopped.current = true; }}>
                Interrompre
            </button>}
            {stage === 'done' && <>
                <button type="button" className="btn secondary" onClick={report}>
                    <Icon name="download" size={16}/>Télécharger le rapport
                </button>
                <button type="button" className="btn primary" onClick={onClose}>Terminer</button>
            </>}
        </footer>
    </Modal>;
}

function ChooseFile({ onFile }: { onFile: (file: File | undefined) => void }) {
    return <>
        <ol className="imp-steps">
            <li>
                <strong>Téléchargez le modèle</strong> et remplissez une rubrique par ligne.
                <button type="button" className="btn secondary small" onClick={() => downloadBytes(planTemplate(), 'modele-plan.xlsx')}>
                    <Icon name="download" size={16}/>Télécharger le modèle Excel
                </button>
            </li>
            <li><strong>Importez le fichier</strong> (.xlsx ou .csv). Vous vérifierez tout avant la création.</li>
        </ol>
        <label className="imp-drop" onDragOver={e => e.preventDefault()}
            onDrop={e => { e.preventDefault(); onFile(e.dataTransfer.files[0]); }}>
            <Icon name="upload" size={30}/>
            <span><strong>Choisir un fichier</strong> ou le déposer ici</span>
            <small>Colonnes : Code, Intitulé, Code du parent, Type, Description, Ordre</small>
            <input type="file" accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                onChange={e => { onFile(e.target.files?.[0]); e.target.value = ''; }}/>
        </label>
    </>;
}
