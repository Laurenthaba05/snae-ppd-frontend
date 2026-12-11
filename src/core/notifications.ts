/**
 * Centre de notifications du personnel : ce qui attend la personne connectée (tâche de validation, versement à contrôler, décision sur un versement). Une notification est
 * personnelle : on ne lit, on ne marque et on n'archive que les siennes. Le serveur reste seul juge ; ici, l'affichage.
 */
export type NotificationFilter = 'UNREAD' | 'ALL' | 'ARCHIVED';

export interface StaffNotification {
    id: string; category: string; title: string; message: string | null; objectType: string | null; objectId: string | null;
    read: boolean; readAt: string | null; archivedAt: string | null; createdAt: string;
}
export interface NotificationPage { items: StaffNotification[]; page: number; size: number; hasMore: boolean; unread: number }
export interface NotificationPreference { category: string; enabled: boolean; emailEnabled?: boolean }

export const FILTERS: Array<[NotificationFilter, string]> = [['UNREAD', 'Non lues'], ['ALL', 'Toutes'], ['ARCHIVED', 'Archivées']];

export const CATEGORY_LABELS: Record<string, string> = {
    READING_ROOM_RESERVATION: 'Réservations de salle de lecture',
    READING_ROOM_SLIP: 'Bulletins de communication',
    READING_ROOM_REPRODUCTION: 'Commandes de reproduction',
    MAIL_DELIVERY_FAILED: 'Échecs du courrier sortant',
    WORKFLOW_TASK: 'Tâches de validation',
    INTAKE_SUBMITTED: 'Versements à contrôler',
    INTAKE_DECISION: 'Décisions sur mes versements',
    ELIMINATION_SUBMITTED: 'Bordereaux d’élimination à viser',
    ELIMINATION_DECIDED: 'Décisions sur mes bordereaux d’élimination',
    ELIMINATION_TO_EXECUTE: 'Bordereaux d’élimination à exécuter',
    TRANSFER_SUBMITTED: 'Bordereaux de versement à recevoir',
    TRANSFER_RECEIVED: 'Réceptions de mes bordereaux de versement',
    TRANSFER_TO_EXECUTE: 'Bordereaux de versement à remettre',
    ACCESS_REQUESTED: 'Demandes d’accès à instruire',
    DEADLINE_APPROACHING: 'Échéances de conservation',
    RISK_FOLLOW_UP: 'Risques et plans d’urgence',
    EXIT_TO_EXAMINE: 'Sorties de collection à examiner',
    EXIT_TO_DECIDE: 'Sorties de collection à décider',
    EXIT_TO_EXECUTE: 'Sorties de collection à exécuter',
    PHYSICAL_EXIT_TO_AUTHORIZE: 'Sorties d’archives à autoriser',
    PHYSICAL_EXIT_DECIDED: 'Décisions sur mes sorties d’archives',
    PHYSICAL_EXIT_TO_HANDLE: 'Archives à remettre',
    PHYSICAL_EXIT_OVERDUE: 'Archives sorties non rentrées'
};
export const CATEGORY_HINTS: Record<string, string> = {
    READING_ROOM_RESERVATION: 'Une réservation est créée, annulée ou déclarée non honorée.',
    READING_ROOM_SLIP: 'Un bulletin est demandé, préparé, refusé, communiqué, restitué ou annulé.',
    READING_ROOM_REPRODUCTION: 'Une commande de reproduction change d’étape.',
    MAIL_DELIVERY_FAILED: 'Un courrier est abandonné après un refus, une expiration ou des essais épuisés. Signalé dans l’application uniquement.',
    WORKFLOW_TASK: 'Une étape d’un circuit de validation attend une personne de votre rôle.',
    INTAKE_SUBMITTED: 'Un versement a été soumis et attend un contrôle.',
    INTAKE_DECISION: 'Un versement que vous avez soumis est accepté, rejeté, à corriger ou reçu.',
    ELIMINATION_SUBMITTED: 'Un bordereau d’élimination a été soumis et attend le visa de l’autorité.',
    ELIMINATION_DECIDED: 'Un bordereau d’élimination que vous avez soumis est visé ou refusé.',
    ELIMINATION_TO_EXECUTE: 'Un bordereau d’élimination est visé : la destruction revient à une troisième personne.',
    TRANSFER_SUBMITTED: 'Un bordereau de versement a été soumis à votre institution et attend sa réception.',
    TRANSFER_RECEIVED: 'Un bordereau de versement que vous avez soumis est reçu ou refusé par l’institution destinataire.',
    TRANSFER_TO_EXECUTE: 'Un bordereau de versement est reçu : la remise revient à une troisième personne.',
    ACCESS_REQUESTED: 'Un lecteur du portail demande l’accès à un document de votre institution.',
    DEADLINE_APPROACHING: 'Des échéances de conservation de votre institution arrivent à terme ou sont dépassées (une fois par jour au plus).',
    RISK_FOLLOW_UP: 'Des revues de risques, des mesures ou des plans d’urgence des emplacements de conservation arrivent à échéance ou sont en retard (une fois par jour au plus).',
    EXIT_TO_EXAMINE: 'Une sortie définitive d’un bien a été proposée : son examen juridique revient à une autre personne que celle qui l’a proposée.',
    EXIT_TO_DECIDE: 'Une sortie définitive d’un bien est examinée : la décision revient à une personne qui n’a ni proposé ni examiné la sortie.',
    EXIT_TO_EXECUTE: 'Une sortie définitive d’un bien est décidée : son exécution revient à une personne autre que celle qui a décidé.',
    PHYSICAL_EXIT_TO_AUTHORIZE: 'Une sortie de réserve d’une archive physique de votre périmètre est demandée et attend votre autorisation (une autre personne que le demandeur).',
    PHYSICAL_EXIT_DECIDED: 'Une sortie d’archive que vous avez demandée est autorisée ou refusée.',
    PHYSICAL_EXIT_TO_HANDLE: 'Une sortie d’archive est autorisée : le magasin doit la remettre.',
    PHYSICAL_EXIT_OVERDUE: 'Une archive sortie de réserve n’est pas rentrée à la date prévue : rappel au magasin et à la personne qui l’a demandée (une fois par jour au plus).'
};
export const categoryLabel = (category: string): string => CATEGORY_LABELS[category] ?? 'Notification';

/** Un domaine regroupe des catégories : il donne leur repère (icône, teinte) dans la boîte et leur place dans les préférences. */
export interface NotificationDomain { key: string; label: string; icon: string; categories: readonly string[] }

export const NOTIFICATION_DOMAINS: readonly NotificationDomain[] = [
    { key: 'intake', label: 'Versements et transferts', icon: 'inbox',
        categories: ['INTAKE_SUBMITTED', 'INTAKE_DECISION', 'TRANSFER_SUBMITTED', 'TRANSFER_RECEIVED', 'TRANSFER_TO_EXECUTE'] },
    { key: 'workflow', label: 'Validation', icon: 'check', categories: ['WORKFLOW_TASK'] },
    { key: 'elimination', label: 'Élimination', icon: 'trash',
        categories: ['ELIMINATION_SUBMITTED', 'ELIMINATION_DECIDED', 'ELIMINATION_TO_EXECUTE'] },
    { key: 'retention', label: 'Conservation', icon: 'hourglass', categories: ['DEADLINE_APPROACHING', 'RISK_FOLLOW_UP'] },
    { key: 'consultation', label: 'Consultation et salle de lecture', icon: 'book',
        categories: ['ACCESS_REQUESTED', 'READING_ROOM_RESERVATION', 'READING_ROOM_SLIP', 'READING_ROOM_REPRODUCTION'] },
    { key: 'physical', label: 'Archives physiques', icon: 'box',
        categories: ['PHYSICAL_EXIT_TO_AUTHORIZE', 'PHYSICAL_EXIT_DECIDED', 'PHYSICAL_EXIT_TO_HANDLE', 'PHYSICAL_EXIT_OVERDUE'] },
    { key: 'heritage', label: 'Patrimoine', icon: 'landmark', categories: ['EXIT_TO_EXAMINE', 'EXIT_TO_DECIDE', 'EXIT_TO_EXECUTE'] },
    { key: 'system', label: 'Système', icon: 'mail', categories: ['MAIL_DELIVERY_FAILED'] }
];
const OTHER_DOMAIN: NotificationDomain = { key: 'other', label: 'Autres notifications', icon: 'bell', categories: [] };

/** Le domaine d'une catégorie ; une catégorie que l'on ne connaît pas va dans « Autres notifications ». */
export const domainOf = (category: string): NotificationDomain =>
    NOTIFICATION_DOMAINS.find(domain => domain.categories.includes(category)) ?? OTHER_DOMAIN;

export interface PreferenceGroup { domain: NotificationDomain; items: NotificationPreference[] }

/** Les préférences rangées par domaine, dans l'ordre des domaines ; seules les catégories que le serveur propose y figurent. */
export function groupPreferences(preferences: readonly NotificationPreference[]): PreferenceGroup[] {
    const groups: PreferenceGroup[] = [];
    for (const domain of [...NOTIFICATION_DOMAINS, OTHER_DOMAIN]) {
        const items = preferences.filter(preference => domainOf(preference.category) === domain);
        if (items.length) groups.push({ domain, items });
    }
    return groups;
}

/** Le jour d'une notification : « Aujourd'hui », « Hier », « Cette semaine » (moins de sept jours), « Plus ancien ». */
export function dayLabel(iso: string, now: number = Date.now()): string {
    const at = new Date(iso);
    if (Number.isNaN(at.getTime())) return 'Date inconnue';
    const startOf = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
    const days = Math.round((startOf(new Date(now)) - startOf(at)) / 86_400_000);
    return days <= 0 ? 'Aujourd’hui' : days === 1 ? 'Hier' : days < 7 ? 'Cette semaine' : 'Plus ancien';
}

export interface DayGroup<T> { label: string; items: T[] }

/** Les notifications rangées par jour, sans changer leur ordre : deux notifications voisines du même jour vont ensemble. */
export function groupByDay<T extends { createdAt: string }>(items: readonly T[], now: number = Date.now()): Array<DayGroup<T>> {
    const groups: Array<DayGroup<T>> = [];
    for (const item of items) {
        const label = dayLabel(item.createdAt, now);
        const last = groups[groups.length - 1];
        if (last?.label === label) last.items.push(item); else groups.push({ label, items: [item] });
    }
    return groups;
}

/** La page où se traite la notification ; `null` quand on ne sait pas où elle mène (elle reste lisible). */
export function notificationPath(objectType: string | null, objectId: string | null): string | null {
    if (!objectType || !objectId) return null;
    if (objectType === 'READING_ROOM_RESERVATION') return '/app/notifications?reservation=' + encodeURIComponent(objectId);
    if (objectType === 'COMMUNICATION_SLIP') return '/app/notifications?bulletin=' + encodeURIComponent(objectId);
    if (objectType === 'REPRODUCTION_ORDER') return '/app/notifications?reproduction=' + encodeURIComponent(objectId);
    if (objectType === 'MAIL_DELIVERY') return '/app/notifications?courrier=' + encodeURIComponent(objectId);
    if (objectType === 'DOCUMENT') return `/app/documents/${objectId}`;
    if (objectType === 'DOSSIER') return `/app/dossiers/${objectId}`;
    if (objectType === 'ENTREE_ARCHIVISTIQUE') return `/app/versements?entree=${encodeURIComponent(objectId)}`;
    // les bordereaux d'élimination et de versement se traitent sur la page des éliminations ;
    // les demandes d'accès, dans les consultations
    if (objectType === 'BORDEREAU_ELIMINATION') return `/app/eliminations?bordereau=${encodeURIComponent(objectId)}`;
    if (objectType === 'TRANSFERT_ARCHIVES') return `/app/eliminations?transfert=${encodeURIComponent(objectId)}`;
    if (objectType === 'DEMANDE_ACCES_PORTAIL') return `/app/consultations?tab=portail&demande=${encodeURIComponent(objectId)}`;
    // la sortie d'un bien se traite dans l'onglet « Sortie de collection » de sa fiche
    if (objectType === 'BIEN_PATRIMONIAL') return `/app/patrimoine?bien=${objectId}`;
    // la sortie d'une archive physique se traite dans la file des demandes, depuis la fiche de l'archive
    if (objectType === 'ARCHIVE_PHYSIQUE') return `/app/archives-physiques?archive=${encodeURIComponent(objectId)}`;
    return null;
}

/**
 * « il y a 5 min », « il y a 3 h », « hier », « il y a 4 j », puis la date.
 * Une date future ou illisible s'écrit « à l’instant » ou « date inconnue ».
 */
export function relativeTime(iso: string, now: number = Date.now()): string {
    const at = Date.parse(iso);
    if (Number.isNaN(at)) return 'date inconnue';
    const seconds = Math.floor((now - at) / 1000);
    if (seconds < 60) return 'à l’instant';
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `il y a ${minutes} min`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `il y a ${hours} h`;
    const days = Math.floor(hours / 24);
    if (days === 1) return 'hier';
    if (days < 7) return `il y a ${days} j`;
    return new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(at));
}

/** Le chiffre du badge de la cloche : rien à zéro, « 99+ » au-delà. */
export const unreadBadge = (count: number): string => (count <= 0 ? '' : count > 99 ? '99+' : String(count));

/** Le texte lu par un lecteur d'écran pour la cloche. */
export function bellLabel(count: number): string {
    if (count <= 0) return 'Notifications, aucune non lue';
    return `Notifications, ${count} non lue${count > 1 ? 's' : ''}`;
}

/** Intervalle de relecture du compteur, tant que la page est affichée. */
export const POLL_MS = 60_000;
