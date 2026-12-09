/**
 * Les mots courants de l'archivage, en clair : le terme français d'abord, le sigle entre parenthèses.
 * Classés par ordre alphabétique (vérifié par un test).
 */
export interface GlossaryEntry {
    term: string;
    meaning: string;
}

export const GLOSSARY: readonly GlossaryEntry[] = [
    {
        term: 'Bordereau',
        meaning:
            'La liste des documents versés ou éliminés, avec leur description.'
    },
    {
        term: 'Cote',
        meaning:
            'Le code qui range un original papier : il dit où le retrouver.'
    },
    {
        term: 'Durée d’utilité administrative (DUA)',
        meaning:
            'Le temps pendant lequel le service a encore besoin du document. À la fin, on décide de son sort final.'
    },
    {
        term: 'Élimination',
        meaning:
            'La destruction contrôlée d’un document, prouvée par un certificat.'
    },
    {
        term: 'Empreinte numérique (SHA-256)',
        meaning:
            'Un code calculé à partir du fichier. Si le fichier change, le code change : il prouve que le fichier n’a pas été modifié.'
    },
    {
        term: 'Journal de conservation (PREMIS)',
        meaning:
            'La liste des événements de la vie d’un fichier : contrôle, copie, changement de format.'
    },
    {
        term: 'Lecture du texte (OCR)',
        meaning:
            'Le logiciel lit le texte d’une image numérisée, ce qui permet de la retrouver par la recherche.'
    },
    {
        term: 'Paquet d’archivage (BagIt)',
        meaning:
            'Un dossier de fichiers accompagné de la liste de leurs empreintes, pour vérifier qu’aucun ne manque.'
    },
    {
        term: 'Paquet de conservation (AIP) et paquet de diffusion (DIP)',
        meaning:
            'Le premier est ce que l’on garde : les fichiers et leur description. Le second est ce que l’on remet à un lecteur.'
    },
    {
        term: 'Plan de classement',
        meaning:
            'L’arbre des rubriques de l’institution, où l’on range les dossiers et les documents.'
    },
    {
        term: 'Rubrique',
        meaning:
            'Une case du plan de classement.'
    },
    {
        term: 'Scellement',
        meaning:
            'Le geste qui fige un document : il n’est plus modifiable, et son empreinte est gardée.'
    },
    {
        term: 'Sort final',
        meaning:
            'Ce qui arrive à un document à la fin de sa durée : conservation définitive ou élimination.'
    },
    {
        term: 'Standard d’échange de versements (SEDA)',
        meaning:
            'Le format français standard pour échanger des versements entre services.'
    },
    {
        term: 'Versement',
        meaning:
            'La remise de documents à un service d’archives.'
    }
];
