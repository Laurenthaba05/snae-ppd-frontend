import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { StaffNavigation } from '../../src/ui/StaffNavigation';
import { navigationSections, moduleVisible, shortMenuOf, type NavigationItem } from '../../src/design/navigation';
import type { Me } from '../../src/core/types';

const items: NavigationItem[] = [
    { path:'users', label:'Utilisateurs', ok:true },
    { path:'recherche', label:'Recherche', ok:true },
    { path:'documents', label:'Documents', ok:true },
    { path:'ocr', label:'OCR et indexation', ok:true },
    { path:'scanners', label:'Scanners', ok:true },
    { path:'codification', label:'Codification des références', ok:true },
    { path:'roles', label:'Rôles confidentiels', ok:false },
    { path:'profile', label:'Mon profil', ok:true }
];
// le compte d'un agent : les écrans de tous les jours, rien de propre à l'archiviste ni à l'administrateur
const agent: NavigationItem[] = [
    { path:'documents', label:'Documents', ok:true }, { path:'dossiers', label:'Dossiers', ok:true },
    { path:'recherche', label:'Recherche', ok:true }, { path:'taches', label:'Boîte des tâches', ok:false },
    { path:'ocr', label:'OCR et indexation', ok:true }, { path:'profile', label:'Mon profil', ok:true }
];
// le compte d'un archiviste : en plus, les versements, le plan de classement et le sort final
const archivist: NavigationItem[] = [
    ...agent, { path:'versements', label:'Versements', ok:true }, { path:'classement', label:'Plan de classement', ok:true },
    { path:'sort-final', label:'Durées et sort final', ok:true }, { path:'fonds', label:'Fonds et producteurs', ok:false },
    { path:'scanners', label:'Scanners', ok:true }
];
const everything = () => screen.getByRole('button', {name:/^Tous les écrans/});
const linksOf = (container: HTMLElement) => within(container).getAllByRole('link').map(link => link.textContent);

it('les rubriques suivent le travail métier, sans perdre ni dupliquer les écrans accessibles', () => {
    const groups = navigationSections([...items, {path:'nouvel-espace',label:'Nouvel espace',ok:true}]);
    expect(groups.map(g => g.id)).toEqual(['workspace','collect','records','reference','identity','support','other']);
    const paths = groups.flatMap(g => g.items.map(i => i.path));
    expect(new Set(paths).size).toBe(paths.length);
    expect(paths).toEqual(expect.arrayContaining(items.filter(i => i.ok).map(i => i.path)));
    expect(paths).not.toContain('roles');
    expect(paths).toContain('nouvel-espace');
});

it('le menu court : l’essentiel de tous les jours, puis les rubriques du métier selon ce que le compte permet', () => {
    expect(shortMenuOf(agent).daily.map(i => i.path)).toEqual(['documents', 'dossiers', 'recherche']);
    expect(shortMenuOf(agent).sections).toEqual([]);                              // aucun écran propre à un métier
    const archives = shortMenuOf(archivist);
    expect(archives.sections.map(s => s.id)).toEqual(['archives']);
    expect(archives.sections[0]!.items.map(i => i.path)).toEqual(['versements', 'classement', 'sort-final']);   // « Fonds » n'est pas permis
    const admin = shortMenuOf([...agent, { path:'users', label:'Utilisateurs', ok:true }, { path:'roles', label:'Rôles', ok:false }]);
    expect(admin.sections.map(s => [s.id, s.items.map(i => i.path)])).toEqual([['admin', ['users']]]);
    // un écran seulement « signal » mais sans entrée permise ne fait pas apparaître de rubrique vide
    expect(shortMenuOf([{ path:'conservation', label:'Conservation', ok:true }]).sections).toEqual([]);
    expect(shortMenuOf([{ path:'documents', label:'Documents', ok:false }]).daily).toEqual([]);
});

it('affiche le menu court d’abord ; tous les autres écrans se déplient sous « Tous les écrans », sans doublon', () => {
    render(<StaffNavigation items={archivist} section="" demo={false} onGo={() => {}} />);
    const nav = screen.getByRole('navigation');
    // visible tout de suite : l'accueil, l'essentiel, la rubrique du métier
    expect(linksOf(nav)).toEqual(['Mon travail', 'Documents', 'Dossiers', 'Recherche', 'Versements', 'Plan de classement', 'Durées et sort final']);
    expect(within(nav).getByRole('region', {name:'Archives'})).toBeTruthy();
    expect(everything().getAttribute('aria-expanded')).toBe('false');
    expect(everything().textContent).toContain('3');                                // OCR, Scanners, Mon profil : trois écrans restent
    expect(within(nav).queryByRole('link', {name:'Scanners'})).toBeNull();
    fireEvent.click(everything());
    expect(everything().getAttribute('aria-expanded')).toBe('true');
    expect(within(nav).getAllByRole('button').some(b => b.textContent?.startsWith('Collecte & traitement'))).toBe(true);
    const names = within(nav).getAllByRole('link').map(link => link.textContent);
    expect(new Set(names).size).toBe(names.length);                                  // un écran n'est listé qu'une fois
});

it('sans écran propre à un métier, ni « Archives » ni « Administration » : seulement l’essentiel', () => {
    render(<StaffNavigation items={agent} section="documents" demo={false} onGo={() => {}} />);
    const nav = screen.getByRole('navigation');
    expect(linksOf(nav)).toEqual(['Mon travail', 'Documents', 'Dossiers', 'Recherche']);
    expect(within(nav).queryByRole('region')).toBeNull();
    expect(within(nav).queryByText('Administration')).toBeNull();
    expect(screen.getByRole('link', {name:'Documents'}).getAttribute('aria-current')).toBe('page');
});

it('un compte qui n’a aucun écran du menu court voit directement la liste complète, sans « Tous les écrans »', () => {
    const reader: NavigationItem[] = [{ path:'espace-lecteurs', label:'Consultation & diffusion', ok:true }];
    render(<StaffNavigation items={reader} section="" demo={false} onGo={() => {}} />);
    expect(screen.queryByRole('button', {name:/^Tous les écrans/})).toBeNull();
    expect(screen.getByRole('link', {name:'Consultation & diffusion'}).getAttribute('href')).toBe('/portail/gestion');
});

it('ouvre « Tous les écrans » et la rubrique courante quand la page n’est pas dans le menu court', () => {
    render(<StaffNavigation items={items} section="ocr" demo={false} onGo={() => {}} />);
    expect(everything().getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('button', {name:'Collecte & traitement'}).getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('link', {name:'OCR et indexation'}).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('link', {name:'OCR et indexation'}).getAttribute('href')).toBe('/app/ocr');
    expect(screen.getByRole('link', {name:'Utilisateurs'})).toBeTruthy();            // dans le menu court, toujours là
    fireEvent.click(screen.getByRole('button', {name:'Référentiels & règles'}));
    expect(screen.getByRole('link', {name:'Codification des références'})).toBeTruthy();
    expect(screen.queryByRole('link', {name:'Scanners'})).toBeNull();                // un seul volet ouvert à la fois
    expect(screen.queryByText('Rôles confidentiels')).toBeNull();
});

it('le filtre retrouve les accents, les rubriques et les mots multiples sans révéler les écrans interdits', () => {
    render(<StaffNavigation items={items} section="" demo={false} onGo={() => {}} />);
    fireEvent.click(everything());
    const field = screen.getByRole('searchbox', {name:'Filtrer le menu'});
    fireEvent.change(field, {target:{value:'references codification'}});
    expect(screen.getByRole('link', {name:'Codification des références'})).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('Écrans trouvés : 1');
    fireEvent.change(field, {target:{value:'collecte'}});
    expect(screen.getByRole('link', {name:'Scanners'})).toBeTruthy();
    expect(screen.getByRole('link', {name:'OCR et indexation'})).toBeTruthy();
    fireEvent.change(field, {target:{value:'confidentiels'}});
    expect(screen.getByText('Aucun écran accessible ne correspond à ce filtre.')).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('Écrans trouvés : 0');
    fireEvent.click(screen.getByRole('button', {name:'Effacer le filtre du menu'}));
    expect(document.activeElement).toBe(field);
    expect(screen.getByRole('link', {name:'Recherche'})).toBeTruthy();
});

it('une navigation ouvre la nouvelle rubrique et enlève le filtre précédent', () => {
    const view = render(<StaffNavigation items={items} section="ocr" demo={false} onGo={() => {}} />);
    fireEvent.change(screen.getByRole('searchbox'), {target:{value:'ocr'}});
    view.rerender(<StaffNavigation items={items} section="codification" demo={false} onGo={() => {}} />);
    expect((screen.getByRole('searchbox') as HTMLInputElement).value).toBe('');
    expect(screen.getByRole('link', {name:'Codification des références'}).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('button', {name:'Référentiels & règles'}).getAttribute('aria-expanded')).toBe('true');
});

it('retire immédiatement un droit révoqué, du menu court comme des rubriques, même avec un filtre actif', () => {
    const view = render(<StaffNavigation items={items} section="ocr" demo={false} onGo={() => {}} />);
    expect(screen.getByRole('region', {name:'Administration'})).toBeTruthy();
    fireEvent.change(screen.getByRole('searchbox'), {target:{value:'scanners'}});
    const without = (path: string) => items.map(i => ({...i,ok:i.ok && i.path !== path}));
    view.rerender(<StaffNavigation items={without('scanners')} section="ocr" demo={false} onGo={() => {}} />);
    expect(screen.queryByRole('link', {name:'Scanners'})).toBeNull();
    expect(screen.getByRole('status').textContent).toBe('Écrans trouvés : 0');
    view.rerender(<StaffNavigation items={without('users')} section="ocr" demo={false} onGo={() => {}} />);
    expect(screen.queryByRole('link', {name:'Utilisateurs'})).toBeNull();
    expect(screen.queryByRole('region', {name:'Administration'})).toBeNull();        // plus d'écran « signal » : la rubrique disparaît
});

it('conserve la navigation SPA et le comportement natif des clics modifiés', () => {
    const go = vi.fn();
    render(<StaffNavigation items={items} section="ocr" demo={false} onGo={go} />);
    const link = screen.getByRole('link', {name:'Scanners'});
    const modified = new MouseEvent('click', {bubbles:true,cancelable:true,ctrlKey:true});
    // Observer le traitement avant d'annuler le comportement natif de jsdom.
    let prevented = true;
    document.addEventListener('click', event => { prevented = event.defaultPrevented; event.preventDefault(); }, {once:true});
    link.dispatchEvent(modified);
    expect(prevented).toBe(false);
    expect(go).not.toHaveBeenCalled();
    fireEvent.click(link);
    expect(go).toHaveBeenCalledWith('scanners');
    fireEvent.click(screen.getByRole('link', {name:'Documents'}));
    expect(go).toHaveBeenLastCalledWith('documents');
    fireEvent.click(screen.getByRole('link', {name:'Mon travail'}));
    expect(go).toHaveBeenLastCalledWith('');
});

it('un agent de recette ne voit que les écrans de son périmètre autorisé', () => {
    const me = {user:{id:'agent',status:'ACTIF',accountType:'USER'},grants:[{permission:'DOCUMENT_READ',scope:'INSTITUTION',institutionId:'M-001',departmentId:null,expiresAt:null}]} as Me;
    const routes = [{path:'documents',label:'Documents'},{path:'ocr',label:'OCR et indexation'},{path:'conservation',label:'Conservation'}];
    const allowed = (institutionId:string) => routes.map(i => ({...i,ok:moduleVisible(me,i.path,{institutionId})}));
    const view = render(<StaffNavigation items={allowed('M-001')} section="documents" demo={false} onGo={() => {}} />);
    const nav = screen.getByRole('navigation');
    expect(within(nav).getByRole('link', {name:'Documents'})).toBeTruthy();
    expect(within(nav).queryByText('OCR et indexation')).toBeNull();
    expect(within(nav).queryByText('Conservation')).toBeNull();
    view.rerender(<StaffNavigation items={allowed('M-002')} section="documents" demo={false} onGo={() => {}} />);
    expect(within(nav).queryByRole('link', {name:'Documents'})).toBeNull();
});
