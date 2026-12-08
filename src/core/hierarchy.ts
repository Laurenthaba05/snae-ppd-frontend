/** Les calculs communs aux imports hiérarchiques : chaque ligne d'un fichier peut dépendre d'une autre ligne du même fichier. */

/** `parents` : pour chaque ligne, la ligne du fichier dont elle dépend, ou `null`. Rend les lignes qui reviennent à elles-mêmes. */
export function loopedLines(parents: ReadonlyMap<number, number | null>): Set<number> {
    const looped = new Set<number>();
    for (const line of parents.keys()) {
        const seen = new Set<number>([line]);
        for (let cursor = parents.get(line) ?? null; cursor !== null; cursor = parents.get(cursor) ?? null) {
            if (cursor === line) looped.add(line);
            // une boucle qui ne passe pas par la ligne de départ est signalée par ses propres membres
            if (seen.has(cursor)) break;
            seen.add(cursor);
        }
    }
    return looped;
}

/** L'ordre de création : chaque ligne après celle dont elle dépend. Les lignes écartées de `wanted` sont ignorées. */
export function parentFirst(wanted: readonly number[], parents: ReadonlyMap<number, number | null>): number[] {
    const kept = new Set(wanted);
    const placed = new Set<number>();
    const order: number[] = [];
    const place = (line: number) => {
        if (placed.has(line) || !kept.has(line)) return;
        placed.add(line);
        const parent = parents.get(line) ?? null;
        if (parent !== null) place(parent);
        order.push(line);
    };
    wanted.forEach(place);
    return order;
}
