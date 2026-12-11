import test from 'node:test';
import assert from 'node:assert/strict';
import {
    CATEGORY_LABELS, NOTIFICATION_DOMAINS, bellLabel, categoryLabel, dayLabel, domainOf, groupByDay, groupPreferences, notificationPath, relativeTime,
    unreadBadge
} from '../.test-build/notifications.js';

const NOW = Date.parse('2026-10-10T12:00:00Z');
const ago = seconds => new Date(NOW - seconds * 1000).toISOString();

test('Le temps écoulé se dit en français, de l’instant à la date', () => {
    assert.equal(relativeTime(ago(5), NOW), 'à l’instant');
    assert.equal(relativeTime(ago(-30), NOW), 'à l’instant');
    assert.equal(relativeTime(ago(5 * 60), NOW), 'il y a 5 min');
    assert.equal(relativeTime(ago(3 * 3600), NOW), 'il y a 3 h');
    assert.equal(relativeTime(ago(30 * 3600), NOW), 'hier');
    assert.equal(relativeTime(ago(4 * 86400), NOW), 'il y a 4 j');
    assert.match(relativeTime(ago(40 * 86400), NOW), /2026/);
    assert.equal(relativeTime('pas une date', NOW), 'date inconnue');
});

test('Le badge de la cloche : rien à zéro, plafonné à 99+', () => {
    assert.equal(unreadBadge(0), '');
    assert.equal(unreadBadge(-2), '');
    assert.equal(unreadBadge(7), '7');
    assert.equal(unreadBadge(99), '99');
    assert.equal(unreadBadge(100), '99+');
    assert.equal(bellLabel(0), 'Notifications, aucune non lue');
    assert.equal(bellLabel(1), 'Notifications, 1 non lue');
    assert.equal(bellLabel(5), 'Notifications, 5 non lues');
});

test('Une notification mène à l’objet qu’elle désigne, ou nulle part quand on l’ignore', () => {
    const id = '80f0f431-a8f1-4da0-b0b2-bbca91b9a739';
    assert.equal(notificationPath('DOCUMENT', id), `/app/documents/${id}`);
    assert.equal(notificationPath('DOSSIER', id), `/app/dossiers/${id}`);
    assert.equal(notificationPath('ENTREE_ARCHIVISTIQUE', id), `/app/versements?entree=${id}`);
    assert.equal(notificationPath('BORDEREAU_ELIMINATION', id), `/app/eliminations?bordereau=${id}`);
    assert.equal(notificationPath('TRANSFERT_ARCHIVES', id), `/app/eliminations?transfert=${id}`);
    assert.equal(notificationPath('DEMANDE_ACCES_PORTAIL', id), `/app/consultations?tab=portail&demande=${id}`);
    assert.equal(notificationPath('INCONNU', id), null);
    assert.equal(notificationPath(null, null), null);
    assert.equal(notificationPath('DOCUMENT', null), null);
});

test('Chaque catégorie a un libellé, une inconnue reste générique', () => {
    // les mêmes catégories que celles que le serveur émet (NotificationCategories.ALL) : une catégorie sans libellé s'afficherait « Notification »
    for (const code of ['WORKFLOW_TASK', 'INTAKE_SUBMITTED', 'INTAKE_DECISION', 'ELIMINATION_SUBMITTED', 'ELIMINATION_DECIDED', 'ELIMINATION_TO_EXECUTE', 'TRANSFER_SUBMITTED',
        'TRANSFER_RECEIVED', 'TRANSFER_TO_EXECUTE', 'ACCESS_REQUESTED', 'DEADLINE_APPROACHING', 'RISK_FOLLOW_UP', 'EXIT_TO_EXAMINE', 'EXIT_TO_DECIDE', 'EXIT_TO_EXECUTE',
        'PHYSICAL_EXIT_TO_AUTHORIZE', 'PHYSICAL_EXIT_DECIDED', 'PHYSICAL_EXIT_TO_HANDLE', 'PHYSICAL_EXIT_OVERDUE']) assert.ok(CATEGORY_LABELS[code] && !/^[A-Z_]+$/.test(CATEGORY_LABELS[code]), code);
    assert.equal(categoryLabel('NOUVELLE'), 'Notification');
});

test('La sortie d’un bien se traite depuis sa fiche : la notification y mène', () => {
    assert.equal(notificationPath('BIEN_PATRIMONIAL', '00000000-0000-4000-8000-000000000001'), '/app/patrimoine?bien=00000000-0000-4000-8000-000000000001');
    assert.equal(notificationPath('BIEN_PATRIMONIAL', null), null);
});

test('La sortie d’une archive physique mène à sa fiche, où se trouvent ses demandes', () => {
    assert.equal(notificationPath('ARCHIVE_PHYSIQUE', '00000000-0000-4000-8000-000000000002'), '/app/archives-physiques?archive=00000000-0000-4000-8000-000000000002');
    assert.equal(notificationPath('ARCHIVE_PHYSIQUE', null), null);
});

test('Les nouveaux avis de salle et de courrier ouvrent leur cible précise', () => {
    const id='00000000-0000-4000-8000-000000000001';
    for(const [kind,parameter] of [['READING_ROOM_RESERVATION','reservation'],['COMMUNICATION_SLIP','bulletin'],['REPRODUCTION_ORDER','reproduction'],['MAIL_DELIVERY','courrier']])
        assert.equal(notificationPath(kind,id), `/app/notifications?${parameter}=${id}`);
});

// 10 octobre 2026, midi, heure locale : « il y a N jours » se compte en jours civils, pas en heures
const MIDI = new Date(2026, 9, 10, 12, 0, 0).getTime();
const jour = (daysAgo, hour = 9) => new Date(2026, 9, 10 - daysAgo, hour, 0, 0).toISOString();

test('Le jour d’une notification se dit en jours civils : aujourd’hui, hier, cette semaine, plus ancien', () => {
    assert.equal(dayLabel(jour(0, 8), MIDI), 'Aujourd’hui');
    assert.equal(dayLabel(jour(0, 23), MIDI), 'Aujourd’hui');
    assert.equal(dayLabel(jour(1, 23), MIDI), 'Hier');
    assert.equal(dayLabel(jour(2), MIDI), 'Cette semaine');
    assert.equal(dayLabel(jour(6), MIDI), 'Cette semaine');
    assert.equal(dayLabel(jour(7), MIDI), 'Plus ancien');
    assert.equal(dayLabel(jour(60), MIDI), 'Plus ancien');
    assert.equal(dayLabel('pas une date', MIDI), 'Date inconnue');
});

test('Les notifications se rangent par jour sans changer leur ordre', () => {
    const items = [{ id: 'a', createdAt: jour(0) }, { id: 'b', createdAt: jour(0, 8) }, { id: 'c', createdAt: jour(3) }, { id: 'd', createdAt: jour(3, 7) },
        { id: 'e', createdAt: jour(30) }];
    const groups = groupByDay(items, MIDI);
    assert.deepEqual(groups.map(g => [g.label, g.items.map(i => i.id)]),
        [['Aujourd’hui', ['a', 'b']], ['Cette semaine', ['c', 'd']], ['Plus ancien', ['e']]]);
    assert.deepEqual(groupByDay([], MIDI), []);
});

test('Chaque catégorie connue appartient à un seul domaine, une inconnue va dans « Autres notifications »', () => {
    const seen = new Set();
    for (const domain of NOTIFICATION_DOMAINS) for (const code of domain.categories) {
        assert.ok(!seen.has(code), 'catégorie en double : ' + code);
        seen.add(code);
        assert.ok(CATEGORY_LABELS[code], 'sans libellé : ' + code);
    }
    for (const code of Object.keys(CATEGORY_LABELS)) assert.ok(seen.has(code), 'sans domaine : ' + code);
    assert.equal(domainOf('TRANSFER_SUBMITTED').key, 'intake');
    assert.equal(domainOf('WORKFLOW_TASK').key, 'workflow');
    assert.equal(domainOf('NOUVELLE').key, 'other');
});

test('Les préférences se rangent par domaine, dans l’ordre des domaines, sans domaine vide', () => {
    const groups = groupPreferences([{ category: 'DEADLINE_APPROACHING', enabled: true }, { category: 'TRANSFER_RECEIVED', enabled: false },
        { category: 'NOUVELLE', enabled: true }, { category: 'INTAKE_SUBMITTED', enabled: true }]);
    assert.deepEqual(groups.map(g => [g.domain.key, g.items.map(i => i.category)]),
        [['intake', ['TRANSFER_RECEIVED', 'INTAKE_SUBMITTED']], ['retention', ['DEADLINE_APPROACHING']], ['other', ['NOUVELLE']]]);
    assert.deepEqual(groupPreferences([]), []);
});
