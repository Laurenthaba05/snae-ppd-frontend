const KEY = 'snae.dernier-type-de-document';

/** Le type de document pris la dernière fois : un simple confort, jamais une condition. */
export const rememberedDocumentType = (): string => {
    try { return localStorage.getItem(KEY) ?? ''; } catch { return ''; }
};

export const rememberDocumentType = (id: string): void => {
    try { localStorage.setItem(KEY, id); } catch { /* le stockage peut être refusé : on redemandera le type */ }
};
