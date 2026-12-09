/**
 * Les fiches « Comment faire » de la page d'aide : une tâche de tous les jours, quelques phrases courtes
 * dans l'ordre où l'on agit, et le bouton qui mène à l'écran où commencer.
 * Chaque phrase est complète (le traducteur travaille phrase par phrase) : ne jamais les assembler.
 */
export interface HowToStart {
    route: string;
    label: string;
    /** « ?nouveau=1 » ouvre directement le formulaire de création sur l'écran visé. */
    query?: string;
}

export interface HowTo {
    id: string;
    title: string;
    summary: string;
    steps: readonly string[];
    start: HowToStart | null;
}

export const HOW_TOS: readonly HowTo[] = [
    {
        id: 'ajouter', title: 'Ajouter un document', summary: 'Du fichier à la fiche, dans une seule fenêtre.',
        steps: [
            'Cliquez sur « Ajouter un document », sur l’accueil ou dans la liste des documents.',
            'Choisissez le fichier sur votre poste : le titre est proposé d’après son nom.',
            'Vérifiez le titre, le dossier et la rubrique, puis validez la fenêtre.',
            'Si vous pouvez valider, cochez la case de validation ; sinon, une personne habilitée le fera depuis « Mon travail ».',
            'Ouvrez la fiche du document et cliquez sur « Terminer » : le document est alors conservé.'
        ],
        start: { route: 'documents', label: 'Ajouter un document', query: '?nouveau=1' }
    },
    {
        id: 'numeriser', title: 'Numériser un document papier', summary: 'Garder la copie numérique d’un original papier.',
        steps: [
            'Numérisez la feuille avec le scanner : vous obtenez un fichier PDF ou une image.',
            'Cliquez sur « Numériser un document papier ».',
            'Cherchez l’original par sa cote ou son titre : le titre et le service se remplissent seuls.',
            'Choisissez le fichier numérisé et validez la fenêtre.',
            'Le document est relié à l’original papier : ouvrez sa fiche et cliquez sur « Terminer ».'
        ],
        start: { route: 'documents', label: 'Numériser un document papier', query: '?papier=1' }
    },
    {
        id: 'dossier', title: 'Créer un dossier', summary: 'Un dossier regroupe les documents d’une même affaire.',
        steps: [
            'Ouvrez « Dossiers » et cliquez sur « Créer un dossier ».',
            'Donnez-lui un titre clair et choisissez sa rubrique dans le plan de classement.',
            'Validez : le dossier est créé et vous pouvez y ajouter des documents.',
            'Pour y classer un document, choisissez ce dossier dans la fenêtre « Ajouter un document ».'
        ],
        start: { route: 'dossiers', label: 'Créer un dossier', query: '?nouveau=1' }
    },
    {
        id: 'retrouver', title: 'Retrouver un document', summary: 'Quelques mots suffisent, les filtres affinent.',
        steps: [
            'Ouvrez « Recherche » et tapez quelques mots du titre ou du contenu.',
            'Affinez avec les filtres : période, type, service ou rubrique.',
            'Triez par date ou par passage trouvé, puis ouvrez le résultat.',
            'Vous ne voyez que les documents que vos droits permettent de consulter.'
        ],
        start: { route: 'recherche', label: 'Ouvrir la recherche' }
    },
    {
        id: 'valider', title: 'Valider une tâche', summary: 'Ce qui attend votre accord, et comment répondre.',
        steps: [
            'Ouvrez « Mon travail » sur l’accueil : les fichiers à valider et les documents à terminer y sont listés avec leur bouton.',
            'Pour un circuit de validation, ouvrez la boîte des tâches puis « À prendre en charge ».',
            'Cliquez sur « Prendre en charge » : la tâche passe dans « Mes tâches ».',
            'Ouvrez le document pour le lire, puis cliquez sur « Terminer » et choisissez la suite proposée.'
        ],
        start: { route: 'taches', label: 'Ouvrir la boîte des tâches' }
    },
    {
        id: 'versement', title: 'Faire un versement', summary: 'Remettre des documents à un service d’archives.',
        steps: [
            'Ouvrez « Versements » puis cliquez sur « Nouveau versement ».',
            'Renseignez le service qui verse et ce qui est versé, puis enregistrez.',
            'Les archives reçoivent la proposition et la contrôlent : vous suivez son état dans la même liste.',
            'Quand le versement est accepté, un accusé de réception est établi.'
        ],
        start: { route: 'versements', label: 'Ouvrir les versements' }
    },
    {
        id: 'mot-de-passe', title: 'Mot de passe oublié', summary: 'Retrouver l’accès à votre compte.',
        steps: [
            'Sur la page de connexion, cliquez sur « Mot de passe oublié ? ».',
            'Suivez les instructions que vous recevez par courriel.',
            'Si rien n’arrive, écrivez à l’assistance de votre institution.'
        ],
        start: null
    }
];

/** Le bouton de départ d'une fiche : seulement si l'écran visé est ouvert à la personne. */
export function startOf(howTo: HowTo, canGo: (route: string) => boolean): HowToStart | null {
    return howTo.start && canGo(howTo.start.route) ? howTo.start : null;
}

export const startPath = (start: HowToStart): string => '/app/' + start.route + (start.query ?? '');
