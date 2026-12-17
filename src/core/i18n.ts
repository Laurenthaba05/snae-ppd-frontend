/**
 * Interface bilingue : le français est la langue source, l'anglais une traduction **partielle**. Les textes de l'application sont écrits en français ; le catalogue associe à un texte
 * français sa traduction anglaise. Un texte absent du catalogue reste en français : on ne devine jamais une traduction, et rien ne casse quand un écran n'est pas traduit.
 *
 * Deux catalogues : `EN` ci-dessous (la coque, les composants communs, la connexion, les notifications, lus par `tr`) et `EN_SCREENS` (`i18nScreens.ts`, **généré** par
 * `scripts/i18n-build.mjs`, les écrans métier), chargé à la demande et appliqué à l'affichage par `ui/domTranslator.ts` : les écrans n'appellent pas `tr`.
 * **Non couvert** : les textes envoyés par le serveur (messages d'erreur, titres de notifications), les données (titres, noms), les documents imprimables et les dates (toujours en
 * français, UTC). Aucune relecture par un traducteur. Voir `docs/INTERFACE-BILINGUE.md` du serveur. Pour un nouvel écran : écrire le texte en français, puis
 * `node scripts/i18n-build.mjs freeze`, traduire le lot, `build`.
 */
export type Locale = 'fr' | 'en';

export const LOCALES: Array<{ code: Locale; label: string; tag: string }> = [
    { code: 'fr', label: 'Français', tag: 'fr' },
    { code: 'en', label: 'English', tag: 'en' }
];
export const DEFAULT_LOCALE: Locale = 'fr';
export const LOCALE_STORAGE_KEY = 'snae-locale-v1';

/** Une valeur lue d'un stockage ou d'un réglage devient une langue connue, ou le français. */
export function parseLocale(value: unknown): Locale {
    return value === 'en' ? 'en' : DEFAULT_LOCALE;
}

export const EN: Readonly<Record<string, string>> = {
    // ---- coque : accès, navigation, groupes
    'Gestion des lecteurs': 'Reader management',
    'Navigation des services aux lecteurs': 'Reader services navigation',
    'Catalogue public': 'Public catalogue',
    'Espace agents': 'Staff workspace',
    'Gestion réservée aux agents habilités': 'Management restricted to authorized staff',
    'Gestion des services aux lecteurs': 'Reader services management',
    'Consulter les documents publiés': 'View published documents',
    'Retour au catalogue public': 'Back to the public catalogue',
    'Archives et patrimoine documentaire': 'Archives and documentary heritage',
    'Gestion des consultations · accès agents': 'Consultation management · staff access',
    'Les services aux lecteurs réunis dans leur portail. Choisissez une activité autorisée dans votre périmètre.': 'Reader services in one portal. Choose an activity authorized within your scope.',
    'Instruire les demandes de consultation et les dérogations.': 'Review consultation requests and exceptions.',
    'Suivre la remise et la restitution des documents.': 'Track document loans and returns.',
    'Gérer les lecteurs, les réservations et les bulletins de communication.': 'Manage readers, reservations and communication slips.',
    'Gérer les comptes lecteurs, les tarifs, les paiements et les abonnements.': 'Manage reader accounts, rates, payments and subscriptions.',
    'Aucun service de gestion n’est autorisé dans ce périmètre. Consultez votre profil ou choisissez une autre institution.': 'No management service is authorized in this scope. Check your profile or choose another institution.',
    'Connectez-vous avec un compte professionnel pour gérer les services aux lecteurs.': 'Sign in with a staff account to manage reader services.',
    'Cette gestion nécessite une connexion au backend réel.': 'This management area requires a connection to the live backend.',
    'Mon activité': 'My activity',
    'Collecte & traitement': 'Acquisition & processing',
    'Archives & classement': 'Archives & classification',
    'Consultation & diffusion': 'Consultation & publication',
    'Conservation & patrimoine': 'Preservation & heritage',
    'Référentiels & règles': 'Reference data & rules',
    'Administration': 'Administration',
    'Aide & profil': 'Help & profile',
    'Autres espaces': 'Other workspaces',
    'Filtrer le menu': 'Filter the menu',
    'Rechercher un écran…': 'Search for a screen…',
    'Effacer le filtre du menu': 'Clear the menu filter',
    'Écrans trouvés :': 'Screens found:',
    'Aucun écran accessible ne correspond à ce filtre.': 'No accessible screen matches this filter.',
    'Aller au contenu': 'Skip to content',
    'Aller à la connexion': 'Skip to sign-in',
    'Fermer le menu': 'Close the menu',
    'Fermer la navigation': 'Close navigation',
    'Ouvrir le menu': 'Open the menu',
    'Navigation principale': 'Main navigation',
    'Tableau de bord': 'Dashboard',
    'Armoiries de la République de Guinée': 'Coat of arms of the Republic of Guinea',
    'Système National d’Archivage Électronique et du Patrimoine Documentaire': 'National System for Electronic Archiving and Documentary Heritage',
    'République de Guinée': 'Republic of Guinea',
    'République de Guinée — retour au tableau de bord': 'Republic of Guinea — back to the dashboard',
    'Travail – Justice – Solidarité': 'Work – Justice – Solidarity',
    'Bêta': 'Beta',
    'Maquette': 'Mockup',
    'Démonstration': 'Demonstration',
    'Identité & organisation': 'Identity & organization',
    'Collecte': 'Collection',
    'Archives': 'Archives',
    'Accès': 'Access',
    'Traitements': 'Processing',
    'Conservation': 'Preservation',
    'Patrimoine': 'Heritage',
    'Pilotage': 'Steering',
    'Accompagnement': 'Support',
    // ---- coque : entrées de menu
    'Institutions': 'Institutions',
    'Départements': 'Departments',
    'Utilisateurs': 'Users',
    'Rôles et habilitations': 'Roles and permissions',
    'Permissions': 'Permissions',
    'Gouvernance': 'Governance',
    'Acquisition & imports': 'Acquisition & imports',
    'Fonds et producteurs': 'Fonds and producers',
    'Motifs et sources juridiques': 'Grounds and legal sources',
    'Circuits de validation': 'Validation workflows',
    'Scanners': 'Scanners',
    'Suivi du traitement': 'Processing tracking',
    'Archives physiques': 'Physical archives',
    'Mes notifications': 'My notifications',
    'Mon profil': 'My profile',
    'Guide & assistance': 'Guide & support',
    'Parcours utilisateurs': 'User journeys',
    'Versements': 'Accessions',
    'Documents': 'Documents',
    'Dossiers': 'Files',
    'Plan de classement': 'Classification scheme',
    'Métadonnées': 'Metadata',
    'Vocabulaires contrôlés': 'Controlled vocabularies',
    'Codification des références': 'Reference codification',
    'Courriers de la GEC': 'GEC mail',
    'Fichiers reçus': 'Received files',
    'Tableau de bord du périmètre': 'Scope dashboard',
    'Tableau de bord national': 'National dashboard',
    'Recherche': 'Search',
    'Consultations': 'Consultations',
    'Communications': 'Communications',
    'Numérisation': 'Digitization',
    'OCR et indexation': 'OCR and indexing',
    'Contrôle qualité': 'Quality control',
    'Durées et sort final': 'Retention periods and final disposition',
    'Gel et restrictions': 'Holds and restrictions',
    'Éliminations': 'Destructions',
    'Salle de lecture': 'Reading room',
    'Portail des lecteurs': 'Readers portal',
    'Patrimoine historique': 'Historical heritage',
    'Restauration': 'Restoration',
    'Indicateurs': 'Indicators',
    'Journal et traçabilité': 'Log and traceability',
    // ---- coque : en-tête, menu utilisateur, périmètre, pied de page
    'Rechercher un document, un dossier, une référence': 'Search for a document, a file, a reference',
    'Rechercher un document, un dossier, une référence…': 'Search for a document, a file, a reference…',
    'Accès rapides aux espaces': 'Quick access to spaces',
    'Accès rapides': 'Quick access',
    'Menu de': 'Menu of',
    'Utilisateur': 'User',
    'Administrateur': 'Administrator',
    'Périmètre départemental': 'Department scope',
    'Périmètre institutionnel': 'Institution scope',
    'Changer de périmètre': 'Change scope',
    'Se déconnecter': 'Sign out',
    'Périmètre de travail': 'Working scope',
    'Choisir une institution': 'Choose an institution',
    'Choisir un département': 'Choose a department',
    'Fermer': 'Close',
    'SNAE-PPD · Archives et patrimoine documentaire': 'SNAE-PPD · Archives and documentary heritage',
    'Proposition institutionnelle · F3 · Recette': 'Institutional proposal · F3 · Acceptance testing',
    'Cet espace n’est pas disponible dans vos habilitations pour le périmètre choisi. Consultez votre profil ou changez de périmètre.':
        'This space is not available with your permissions for the chosen scope. Check your profile or change scope.',
    'Cette section exige une habilitation nationale de lecture de la numérisation.': 'This section requires a national permission to read digitization.',
    'Identifiant de ressource invalide.': 'Invalid resource identifier.',
    'Langue': 'Language',
    // ---- composants communs
    'Chargement des données…': 'Loading data…',
    'Aucun résultat': 'No results',
    'Aucune donnée dans ce périmètre.': 'No data in this scope.',
    'Une erreur est survenue.': 'An error occurred.',
    'Accès refusé': 'Access denied',
    'Opération non aboutie': 'Operation failed',
    'Référence :': 'Reference:',
    'Réessayer la lecture': 'Retry reading',
    'Le serveur ne répond pas': 'The server is not responding',
    'Session terminée': 'Session ended',
    'Introuvable': 'Not found',
    'Impossible en l’état actuel': 'Not possible in the current state',
    'Fichier trop volumineux': 'File too large',
    'Trop de demandes à la fois': 'Too many requests at once',
    'Plus de place sur le serveur de fichiers': 'The file server is full',
    'Service momentanément indisponible': 'Service temporarily unavailable',
    'À corriger': 'To be corrected',
    'Opération interrompue': 'Operation interrupted',
    'L’opération a été arrêtée avant la fin.': 'The operation was stopped before the end.',
    'Action refusée par le navigateur': 'Action refused by the browser',
    'Votre navigateur n’a pas permis cette action.': 'Your browser did not allow this action.',
    'Vérifiez les autorisations du navigateur, puis recommencez.': 'Check the browser permissions, then try again.',
    'Erreur de l’application': 'Application error',
    'L’application a rencontré une erreur inattendue.': 'The application met an unexpected error.',
    'Actualisez la page, puis recommencez. Si cela continue, signalez-le à l’assistance.': 'Refresh the page, then try again. If it goes on, report it to support.',
    'Si cette action fait partie de votre travail, demandez ce droit à l’administrateur de votre institution.': 'If this action is part of your work, ask your institution’s administrator for this right.',
    'Actualisez la page : l’élément a pu être retiré, ou vous n’y avez pas accès.': 'Refresh the page: the item may have been removed, or you may not have access to it.',
    'Actualisez la page pour voir la situation actuelle, puis recommencez.': 'Refresh the page to see the current situation, then try again.',
    'Attendez une minute, puis réessayez.': 'Wait a minute, then try again.',
    'Prévenez la personne qui gère le serveur.': 'Tell the person who manages the server.',
    'Réessayez dans quelques minutes. Si cela continue, signalez-le à l’assistance.': 'Try again in a few minutes. If it goes on, report it to support.',
    'Avant de recommencer, vérifiez que l’opération n’a pas déjà été enregistrée.': 'Before trying again, check that the operation has not already been recorded.',
    'Détails pour l’assistance': 'Details for support',
    'Fermer ce message': 'Close this message',
    'Précédente': 'Previous',
    'Suivante': 'Next',
    'Copier l’identifiant': 'Copy the identifier',
    'Date invalide': 'Invalid date',
    // ---- états (pastilles)
    'Actif': 'Active', 'Inactif': 'Inactive', 'Suspendu': 'Suspended', 'Archivé': 'Archived', 'National': 'National', 'Département': 'Department', 'Technique': 'Technical',
    'À examiner': 'To review', 'Appliquée': 'Applied', 'Rejetée': 'Rejected', 'Annulée': 'Cancelled', 'Révoqué': 'Revoked', 'Expiré': 'Expired', 'Brouillon': 'Draft',
    'Semi-actif': 'Semi-active', 'Archive définitive': 'Permanent archive', 'Élimination approuvée': 'Destruction approved', 'Détruit': 'Destroyed', 'Non publié': 'Unpublished',
    'Restreint': 'Restricted', 'Public': 'Public', 'Confidentiel': 'Confidential', 'Secret': 'Secret', 'Validée': 'Validated', 'Obsolète': 'Obsolete', 'Sain': 'Clean',
    'Infecté': 'Infected', 'En quarantaine': 'In quarantine', 'Échec': 'Failed', 'Analyse en attente': 'Scan pending', 'Validé': 'Validated', 'Rejeté': 'Rejected',
    'Planifiée': 'Scheduled', 'À échéance': 'Due', 'En décision': 'Awaiting decision', 'Clôturée': 'Closed', 'Proposée': 'Proposed', 'Exécutée': 'Executed',
    'Conserver définitivement': 'Keep permanently', 'Éliminer': 'Destroy', 'Transférer': 'Transfer', 'Réexaminer': 'Re-examine', 'Clos': 'Closed', 'En cours': 'In progress',
    'Terminé': 'Finished', 'Soumise': 'Submitted', 'Approuvée': 'Approved', 'Non validé': 'Not validated', 'Levée': 'Lifted', 'Expirée': 'Expired', 'Retiré': 'Withdrawn',
    'Ouverte': 'Open', 'Terminée': 'Finished', 'Déposée': 'Submitted', 'En instruction': 'Under review', 'Autorisée': 'Authorised', 'Refusée': 'Refused', 'Demandée': 'Requested',
    'Remise': 'Handed over', 'Restituée': 'Returned', 'Succès': 'Success', 'Partiel': 'Partial', 'À valider': 'To validate', 'En maintenance': 'Under maintenance', 'Ouvert': 'Open',
    // ---- connexion
    'Assistance': 'Help',
    'ARCHIVES ADMINISTRATIVES & PATRIMOINE': 'ADMINISTRATIVE ARCHIVES & HERITAGE',
    'Un espace de travail commun pour organiser les documents publics et préserver notre patrimoine documentaire.': 'A shared workspace to organise public records and preserve our documentary heritage.',
    'Organiser les documents': 'Organise documents',
    'Des dossiers structurés et des responsabilités claires.': 'Structured files and clear responsibilities.',
    'Maîtriser les accès': 'Control access',
    'Des habilitations nominatives, vérifiées par le serveur.': 'Named permissions, checked by the server.',
    'Préserver la mémoire': 'Preserve memory',
    'Une continuité entre administration et patrimoine.': 'Continuity between administration and heritage.',
    'Conserver aujourd’hui. Transmettre demain.': 'Preserve today. Hand down tomorrow.',
    'ESPACE PROFESSIONNEL': 'PROFESSIONAL SPACE',
    'Accès réservé aux utilisateurs habilités': 'Access restricted to authorised users',
    'Connexion à votre espace': 'Sign in to your space',
    'Retrouvez les services et les informations autorisés dans votre périmètre.': 'Find the services and information available within your scope.',
    'Environnement de démonstration': 'Demonstration environment',
    'Ouvrir la démonstration': 'Open the demonstration',
    'Ouverture…': 'Opening…',
    'Adresse e-mail professionnelle': 'Professional e-mail address',
    'Mot de passe': 'Password',
    'Un problème de connexion ?': 'Trouble signing in?',
    'Mot de passe oublié ?': 'Forgot your password?',
    'Choisissez votre mot de passe': 'Choose your password',
    'Rôle *': 'Role *',
    'Nom *': 'Last name *',
    'Prénom *': 'First name *',
    'Adresse professionnelle *': 'Work email *',
    'Identifiant de connexion': 'Login',
    'Le créer maintenant, avec le compte': 'Create it now, with the account',
    'Rattacher un identifiant existant (sub SSO)': 'Attach an existing identity (SSO sub)',
    'La personne se connectera avec son adresse professionnelle. Un mot de passe provisoire, à changer à la première connexion, vous sera montré une seule fois.': 'The person will sign in with their work email. A temporary password, to be changed at first sign-in, will be shown to you once.',
    'Vérification de la création des identifiants…': 'Checking whether logins can be created…',
    'Un identifiant de connexion sera créé avec ce compte : la personne se connectera avec son adresse professionnelle et un mot de passe provisoire.': 'A login will be created with this account: the person will sign in with their work email and a temporary password.',
    'Le nom, le prénom et l’adresse professionnelle sont nécessaires pour créer l’identifiant de connexion.': 'Last name, first name and work email are required to create the login.',
    'Compte et identifiant créés': 'Account and login created',
    'Voici ce qu’il faut transmettre à la personne.': 'This is what to hand over to the person.',
    'Adresse de connexion': 'Sign-in email',
    'Mot de passe provisoire': 'Temporary password',
    'Copier le mot de passe': 'Copy the password',
    'Copié': 'Copied',
    'Terminer': 'Done',
    'La copie a été refusée par le navigateur : recopiez le mot de passe à la main.': 'The browser refused to copy: copy the password by hand.',
    'Ce mot de passe n’est montré qu’une fois et SNAE-PPD ne le conserve pas. Transmettez-le à la personne par un canal sûr : elle devra en choisir un autre à sa première connexion.': 'This password is shown only once and SNAE-PPD does not keep it. Hand it to the person through a safe channel: they will have to choose another one at first sign-in.',
    'Cette demande avait déjà été traitée : le mot de passe provisoire ne peut plus être affiché. La personne peut utiliser « Mot de passe oublié ? » sur la page de connexion.': 'This request had already been processed: the temporary password can no longer be shown. The person can use “Forgot your password?” on the sign-in page.',
    'Rôle du compte': 'Account role',
    'Choisir un rôle': 'Choose a role',
    'Le rôle donne ses permissions au compte, sur son propre périmètre, dès la création.': 'The role gives the account its permissions, within its own scope, from the moment it is created.',
    'Votre compte n’attribue pas de rôle sur ce périmètre : la création d’un compte de personne sera refusée.': 'Your account cannot assign roles in this scope: creating a personal account will be refused.',
    'Aucun rôle actif de cette portée : créez-le d’abord dans « Rôles ».': 'No active role for this scope: create one first under “Roles”.',
    'Chargement des permissions du rôle…': 'Loading the role’s permissions…',
    'Permissions données par ce rôle': 'Permissions given by this role',
    'Ce rôle ne contient aucune permission : il ne peut pas être donné à la création.': 'This role has no permission: it cannot be given at creation.',
    'Ce rôle d’administration ne peut être donné que par l’administration centrale.': 'This administration role can only be given by the central administration.',
    'Un groupe n’accorde aucun droit : les droits viennent du rôle.': 'A group grants no rights: rights come from the role.',
    'À défaut de choix, le compte entre dans le groupe par défaut de son institution, sinon dans le groupe national par défaut. Un groupe n’accorde aucun droit : les droits viennent du rôle.': 'If no group is chosen, the account joins its institution’s default group, otherwise the national default group. A group grants no rights: rights come from the role.',
    'Choisissez le rôle du compte : il lui donne ses permissions dès la création.': 'Choose the account’s role: it gives the account its permissions from creation.',
    'Votre mot de passe est provisoire. Sur la page suivante, ressaisissez-le une fois, puis choisissez le vôtre (12 caractères au moins).': 'Your password is temporary. On the next page, type it once more, then choose your own (at least 12 characters).',
    'Choisir mon mot de passe': 'Choose my password',
    'Connexion en cours…': 'Signing in…',
    'Se connecter': 'Sign in',
    'Redirection…': 'Redirecting…',
    'Utilisez votre compte nominatif. Ne partagez jamais vos identifiants ni votre mot de passe.': 'Use your personal account. Never share your credentials or your password.',
    'Besoin d’un accès ?': 'Need access?',
    'Adressez-vous à l’administrateur de votre institution.': 'Contact your institution’s administrator.',
    'Pour une demande d’accès ou en cas de problème de connexion, écrivez à l’adresse suivante :': 'For an access request or a sign-in problem, write to the following address:',
    'Demande d’accès SNAE-PPD': 'SNAE-PPD access request',
    'Travail · Justice · Solidarité': 'Work · Justice · Solidarity',
    'Interface française': 'English interface',
    // ---- notifications
    'Notifications': 'Notifications',
    'Aucune notification disponible pour le moment': 'No notification available for now',
    'Tout marquer comme lu': 'Mark all as read',
    'Aucune notification pour le moment.': 'No notifications for now.',
    'Voir toutes les notifications': 'See all notifications',
    'MON ESPACE': 'MY SPACE',
    'Ce qui attend votre action : tâches de validation, versements à contrôler, décisions sur vos versements.': 'What is waiting for your action: validation tasks, accessions to check, decisions on your accessions.',
    'Les notifications ne sont pas disponibles en démonstration.': 'Notifications are not available in demonstration mode.',
    'Filtre des notifications': 'Notification filter',
    'Non lues': 'Unread', 'Toutes': 'All', 'Archivées': 'Archived',
    'Rien ne vous attend': 'Nothing is waiting for you',
    'Aucune notification archivée': 'No archived notifications',
    'Aucune notification': 'No notifications',
    'Toutes vos notifications sont lues.': 'All your notifications are read.',
    'La boîte est vide.': 'The inbox is empty.',
    'Ouvrir': 'Open',
    'Marquer comme lue': 'Mark as read',
    'Archiver': 'Archive',
    'Préférences de notification': 'Notification preferences',
    'Ce que vous souhaitez recevoir': 'What you want to receive',
    'Une catégorie refusée ne dépose plus rien dans votre boîte ; les décisions et les tâches elles-mêmes restent consultables dans leurs écrans.':
        'A category you turn off no longer puts anything in your inbox; the decisions and tasks themselves remain available on their own screens.',
    'Tâches de validation': 'Validation tasks',
    'Versements à contrôler': 'Accessions to check',
    'Décisions sur mes versements': 'Decisions on my accessions',
    'Bordereaux d’élimination à viser': 'Destruction schedules to approve',
    'Décisions sur mes bordereaux d’élimination': 'Decisions on my destruction schedules',
    'Bordereaux d’élimination à exécuter': 'Destruction schedules to carry out',
    'Bordereaux de versement à recevoir': 'Transfer lists to receive',
    'Réceptions de mes bordereaux de versement': 'Receipts of my transfer lists',
    'Bordereaux de versement à remettre': 'Transfer lists to hand over',
    'Demandes d’accès à instruire': 'Access requests to review',
    'Échéances de conservation': 'Retention deadlines',
    'Notification': 'Notification'
};

// ---- catalogues complémentaires (écrans métier) : chargés à la demande, par texte exact ou par modèle à paramètres

interface Template { pattern: RegExp; target: string }
const extra = new Map<string, string>();
const templates: Template[] = [];
const PLACEHOLDER = /\{n\}/g;
const REGEX_SPECIALS = /[.*+?^${}()|[\]\\]/g;

/**
 * Ajoute un catalogue complémentaire. Une clé qui contient `{n}` est un **modèle** : chaque `{n}` capte un morceau de texte (un nombre, un nom) et la traduction le reprend par
 * `{1}`, `{2}`… dans l'ordre des captures. Exemple : « Sur {n} fichiers : {n} conformes » → « Out of {1} files: {2} compliant ».
 */
export function registerCatalog(entries: Readonly<Record<string, string>>): void {
    for (const [source, target] of Object.entries(entries)) {
        if (!source.includes('{n}')) { extra.set(source, target); continue; }
        const body = source.split(PLACEHOLDER).map(part => part.replace(REGEX_SPECIALS, '\\$&')).join('(.+?)');
        templates.push({ pattern: new RegExp('^' + body + '$', 's'), target });
    }
}

/** Remet le registre à zéro (tests). */
export function resetCatalogs(): void { extra.clear(); templates.length = 0; memo.clear(); }

const memo = new Map<string, string | null>();
const MEMO_LIMIT = 20000;

/** La traduction d'un texte déjà nettoyé de ses espaces de bordure, ou null s'il n'est dans aucun catalogue. */
const own = (text: string): string | undefined => Object.prototype.hasOwnProperty.call(EN, text) ? EN[text] : undefined;

function lookup(text: string): string | null {
    const exact = own(text) ?? extra.get(text);
    if (exact !== undefined) return exact;
    if (templates.length === 0 || text.length > 400) return null;
    const cached = memo.get(text);
    if (cached !== undefined) return cached;
    let found: string | null = null;
    for (const { pattern, target } of templates) {
        const match = pattern.exec(text);
        if (match) { found = target.replace(/\{(\d+)\}/g, (whole, index) => match[Number(index)] ?? whole); break; }
    }
    if (memo.size >= MEMO_LIMIT) memo.clear();
    memo.set(text, found);
    return found;
}

const NUMBER_HEAD = /^(\d[\d.,/:%-]*)\s+(\D.*)$/s;
const NUMBER_TAIL = /^(\D.*?)\s+(\d[\d.,/:%-]*)$/s;

/**
 * Un texte « 50 % vérifié » ou « Page 3 » est une valeur chiffrée collée à un texte du catalogue (le code assemble la valeur et le libellé). Si le reste est dans le catalogue,
 * la valeur est conservée telle quelle. Seule une valeur qui commence par un chiffre est reconnue : un nom ou une phrase n'est jamais découpé.
 */
function withNumber(text: string): string | null {
    const head = NUMBER_HEAD.exec(text);
    if (head) { const rest = lookup(head[2] ?? ''); if (rest !== null) return `${head[1]} ${rest}`; }
    const tail = NUMBER_TAIL.exec(text);
    if (tail) { const rest = lookup(tail[1] ?? ''); if (rest !== null) return `${rest} ${tail[2]}`; }
    return null;
}

/**
 * Un libellé repris en milieu de phrase change de casse (« à relire » pour « À relire », « Ligne » pour « ligne ») : on cherche la forme de l'autre casse et on rend la traduction
 * dans la casse du texte affiché. Une traduction qui commence par un sigle (« SKOS import ») garde sa majuscule.
 */
function withCase(text: string): string | null {
    const first = text[0];
    if (!first) return null;
    const upper = first.toLocaleUpperCase('fr'), lower = first.toLocaleLowerCase('fr');
    const recase = (value: string, toUpper: boolean): string => {
        const head = value[0], second = value[1];
        if (!head || (second !== undefined && second !== second.toLowerCase())) return value;
        return (toUpper ? head.toLocaleUpperCase('en') : head.toLocaleLowerCase('en')) + value.slice(1);
    };
    if (first === lower && upper !== first) { const found = lookup(upper + text.slice(1)); return found === null ? null : recase(found, false); }
    if (first === upper && lower !== first) { const found = lookup(lower + text.slice(1)); return found === null ? null : recase(found, true); }
    return null;
}

/** Le nombre de textes et de modèles des catalogues complémentaires (pour les mesures de couverture). */
export function catalogSize(): { exact: number; templates: number } { return { exact: extra.size, templates: templates.length }; }

/**
 * La traduction d'un texte français dans la langue demandée ; le texte lui-même si la langue est le français ou s'il n'est pas traduit. Les espaces de bordure sont conservés :
 * les textes d'une interface sont souvent des morceaux (« · à revoir avant le »).
 */
export function translate(locale: Locale, text: string): string {
    if (locale !== 'en') return text;
    const direct = own(text);
    if (direct !== undefined) return direct;
    const trimmed = text.trim();
    if (trimmed.length === 0) return text;
    // Le catalogue est écrit avec des espaces simples : un texte composé de plusieurs morceaux peut en porter deux (« un compte  habilité »), il se retrouve en les réduisant.
    const found = lookup(trimmed) ?? (/\s{2,}|[\n\t]/.test(trimmed) ? lookup(trimmed.replace(/\s+/g, ' ')) : null) ?? withNumber(trimmed) ?? withCase(trimmed);
    if (found === null) return text;
    const start = text.length - text.trimStart().length;
    return text.slice(0, start) + found + text.slice(text.trimEnd().length);
}

/** Les textes du catalogue sans traduction utile (vide, ou identique à la source alors qu'un mot a été traduit ailleurs) : vide quand le catalogue est sain. */
export function catalogProblems(catalog: Readonly<Record<string, string>> = EN): string[] {
    return Object.entries(catalog).flatMap(([source, target]) => {
        const problems: string[] = [];
        if (source.trim().length === 0) problems.push('une clé vide');
        if (target.trim().length === 0) problems.push(`« ${source} » n'a pas de traduction`);
        if (source !== source.trim() || target !== target.trim()) problems.push(`« ${source} » a des espaces en bordure`);
        return problems;
    });
}

/** Un texte avec un nombre : « 3 éléments sur cette page · page 2 » ou sa version anglaise. Le pluriel suit la langue. */
export function pageSummary(locale: Locale, count: number, page: number): string {
    return locale === 'en'
        ? `${count} item${count === 1 ? '' : 's'} on this page · page ${page}`
        : `${count} élément${count > 1 ? 's' : ''} sur cette page · page ${page}`;
}
