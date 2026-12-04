/** Adresse d'assistance de l'écran de connexion. Une valeur qui n'a pas la forme d'une adresse est ignorée : elle n'est jamais placée telle quelle dans un lien. */
export function supportAddress(value: string | undefined): string {
    const address = (value ?? '').trim();
    return /^[^\s@<>"',;:\\()[\]]+@[^\s@<>"',;:\\()[\]]+\.[^\s@<>"',;:\\()[\]]+$/.test(address) ? address : '';
}
