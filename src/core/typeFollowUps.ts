/**
 * Ce que le type d'un document entraîne : les métadonnées à remplir, le classement habituel, le circuit de validation. Le serveur dit
 * ce qui existe ; ici on décide ce qui reste à faire et on le met en mots. Rien n'est appliqué sans le clic d'une personne.
 */
export interface FollowUpNode { nodeId: string; code: string | null; label: string }

/** Une rubrique où l'institution classe d'habitude les documents de ce type : `documents` sur `outOf` documents classés. */
export interface UsualNode extends FollowUpNode { documents: number; outOf: number }

export type CircuitState = 'NONE' | 'AVAILABLE' | 'RUNNING' | 'COMPLETED';

/** Une rubrique `null` : la personne n'a pas le droit de la voir. */
export interface TypeFollowUps {
    /** Faux pour un document clos, annulé ou détruit : il n'y a plus rien à proposer. */
    open: boolean;
    typeLabel: string;
    /** Une proposition de type assez nette attend une décision : elle passe avant le reste. */
    typeToConfirm: boolean;
    metadata: { fields: number; filled: number; missingRequired: string[] } | null;
    classification: { current: FollowUpNode | null; usual: UsualNode[]; canClassify: boolean } | null;
    circuit: { state: CircuitState; name: string | null; canStart: boolean } | null;
}

export interface MetadataStep { sentence: string; required: boolean }

/** Les métadonnées obligatoires manquantes ; sinon, des champs du type encore tous vides ; sinon rien à dire. */
export function metadataStep(view: TypeFollowUps): MetadataStep | null {
    const metadata = view.metadata;
    if (!metadata || metadata.fields === 0) return null;
    if (metadata.missingRequired.length > 0)
        return { sentence: `Métadonnées obligatoires à remplir : ${metadata.missingRequired.join(', ')}.`, required: true };
    if (metadata.filled > 0) return null;
    const count = metadata.fields;
    const sentence = count > 1
        ? `${count} champs de métadonnées sont prévus pour ce type.`
        : 'Un champ de métadonnées est prévu pour ce type.';
    return { sentence, required: false };
}

/** Les rubriques habituelles à proposer : seulement tant que le document n'est pas classé. */
export const usualNodes = (view: TypeFollowUps): UsualNode[] =>
    view.classification && !view.classification.current ? view.classification.usual : [];

export const nodeName = (node: FollowUpNode): string => node.code ? `${node.code} — ${node.label}` : node.label;

export interface CircuitStep { name: string; blocked: boolean; canStart: boolean }

/** Un circuit prévu et pas encore démarré. `blocked` : il attend les métadonnées obligatoires. */
export function circuitStep(view: TypeFollowUps): CircuitStep | null {
    const circuit = view.circuit;
    if (!circuit || circuit.state !== 'AVAILABLE' || !circuit.name) return null;
    return { name: circuit.name, blocked: (view.metadata?.missingRequired.length ?? 0) > 0, canStart: circuit.canStart };
}

/** La carte ne se montre que s'il reste quelque chose à faire ou à décider. */
export function hasFollowUps(view: TypeFollowUps): boolean {
    if (!view.open) return false;
    return view.typeToConfirm || metadataStep(view) !== null || usualNodes(view).length > 0 || circuitStep(view) !== null;
}
