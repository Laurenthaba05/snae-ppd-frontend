import type { ClassificationNode } from './types.js';

/** Les calculs sur l'arbre du plan de classement. */

const bySequence = (a: ClassificationNode, b: ClassificationNode) =>
    (a.ordre ?? 0) - (b.ordre ?? 0) || (a.code ?? '').localeCompare(b.code ?? '') || a.libelle.localeCompare(b.libelle);

export interface PlacedNode { node: ClassificationNode; depth: number }

/** Le plan dans l'ordre de lecture. Une rubrique dont le parent n'est pas dans la liste se lit à la racine : rien ne disparaît. */
export function orderedPlan(nodes: readonly ClassificationNode[]): PlacedNode[] {
    const known = new Set(nodes.map(node => node.id));
    const children = new Map<string, ClassificationNode[]>();
    for (const node of nodes) {
        const parent = node.parentId && known.has(node.parentId) ? node.parentId : '';
        children.set(parent, [...(children.get(parent) ?? []), node]);
    }
    const result: PlacedNode[] = [];
    const walk = (parent: string, depth: number) => {
        for (const node of [...(children.get(parent) ?? [])].sort(bySequence)) {
            result.push({ node, depth });
            walk(node.id, depth + 1);
        }
    };
    walk('', 0);
    return result;
}

/** La rubrique et tout ce qui est rangé sous elle. */
export function branchOf(nodes: readonly ClassificationNode[], id: string): Set<string> {
    const branch = new Set([id]);
    for (let grown = true; grown;) {
        grown = false;
        for (const node of nodes) {
            if (node.parentId && branch.has(node.parentId) && !branch.has(node.id)) {
                branch.add(node.id);
                grown = true;
            }
        }
    }
    return branch;
}

/**
 * Où ranger une rubrique : une rubrique active, hors de sa propre branche et du même périmètre. Une rubrique nationale ne se range
 * que sous une rubrique nationale ; une rubrique d'institution, sous une rubrique nationale ou de la même institution.
 */
export function parentChoices(nodes: readonly ClassificationNode[], moved: ClassificationNode): PlacedNode[] {
    const branch = branchOf(nodes, moved.id);
    return orderedPlan(nodes).filter(({ node }) => !branch.has(node.id) && node.statut === 'ACTIF'
        && (!node.institutionId || node.institutionId === moved.institutionId));
}
