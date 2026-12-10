import { ArchivalConcordancePanel } from '../ui/ArchivalConcordancePanel';
import { EntityName } from '../ui/names';
import { documentPreservationVisible } from '../core/screenAccess';
import { DossierCloseButton } from '../ui/DossierClose';
import { RecordDescriptionButton, descriptionEditable } from '../ui/RecordDescription';
import React, { useEffect, useState } from 'react';
import { useSession } from '../auth/session';
import { useWorkspace, RecordWorkspaceProvider } from '../ui/workspace';
import { navigate, usePath } from '../ui/navigation';
import { entryCancelled } from '../core/documentCorrection';
import { ActionsMenu } from '../ui/ActionsMenu';
import { DocumentNextStep } from '../ui/DocumentNextStep';
import { DocumentCorrectionButton } from '../ui/DocumentCorrection';
import { DocumentCorrectionHistory } from '../ui/DocumentCorrectionHistory';
import { DocumentTypeProposalCard } from '../ui/DocumentTypeProposal';
import { DocumentTypeFollowUpsCard } from '../ui/DocumentTypeFollowUps';
import { CancelEntryButton } from '../ui/DocumentEntryCancellation';
import { PageHead, Badge, Busy, ErrorNotice, Empty, Pagination, useResource, CopyId, formatDate, Notice } from '../ui/components';
import { Tabs } from '../ui/Tabs';
import { Icon } from '../ui/icons';
import { DocumentPremisPanel } from '../ui/PreservationPlanning';
import { ArkPanel } from '../ui/Dissemination';
import { DocumentFormPanel, KeywordsPanel } from '../ui/Vocabularies';
import { RecordForm } from './RecordForm';
import { AddDocumentDialog } from '../ui/AddDocumentDialog';
import { AuditEventsTable, AuditDetailDialog } from './Audit';
import { HeritagePanel } from './Heritage';
import { RightsPanel } from './Rights';
import { MetadataPanel } from './Metadata';
import { WorkflowPanel } from './Workflow';
import { can } from '../core/policy';
import type { RecordCatalog, RecordDocument, Dossier, Page, AuditEvent } from '../core/types';
import { DocumentCaptureContext } from '../ui/LotCapture';
import { ReclassifyDialog, classificationEditable } from '../ui/DocumentClassification';
import { ClassificationSuggestionsPanel } from '../ui/ClassificationSuggestions';
import { DocumentArchivalPanel, DocumentRelationsPanel, DocumentTypeName, ClassificationName, DossierLink } from '../ui/RecordInfo';
import { DescriptionTab } from '../ui/DescriptionTab';
import { SignaturesPanel } from '../ui/Signatures';
import { DocumentIntermediateNotice } from '../ui/Intermediate';
import { DocumentTransferNotice } from '../ui/ArchiveTransfers';
import { DocumentHolderNotice } from '../ui/DocumentHolderNotice';
import { DocumentSamplingNotice } from '../ui/SamplingCampaigns';
import { VersionsPanel } from '../ui/RecordFiles';
import { ActorsPanel } from '../ui/RecordActors';
import { PublicationPanel } from '../ui/RecordPublication';
import { LegalHoldsPanel, RetentionPanel } from '../ui/RecordRetention';
export { UploadDialog, PreservationDialog, PreservationEventListPage, VersionsPanel } from '../ui/RecordFiles';
export { AttachActorDialog } from '../ui/RecordActors';
export { ValidateDispositionDialog, EventDispositions, ReleaseHoldDialog, RetentionPanel } from '../ui/RecordRetention';

const recordMeta: Record<RecordCatalog, {
    name: string;
    singular: string;
    icon: string;
    description: string;
}> = {
    documents: { name: 'Documents', singular: 'document', icon: 'document', description: 'Vos textes, images, sons et vidéos, avec leur cote, leur statut et leur confidentialité.' },
    dossiers: { name: 'Dossiers', singular: 'dossier', icon: 'archive', description: 'Les dossiers qui regroupent vos documents.' }
};

export function RecordCatalogPage({ kind }: {
    kind: RecordCatalog;
}) {
    const { me, records, epoch } = useSession();
    const { scope } = useWorkspace();
    const [page, setPage] = useState(0);
    const [filter, setFilter] = useState('');
    const [create, setCreate] = useState(false);
    // « Numériser un document papier » : la même fenêtre d'ajout, pour la copie numérique d'un original papier
    const [paper, setPaper] = useState(false);
    const m = recordMeta[kind];
    useEffect(() => { setPage(0); setFilter(''); }, [kind, scope.institutionId, scope.departmentId]);
    const params = { page, size: 20, institutionId: scope.institutionId, departmentId: scope.departmentId, ...(filter.trim()?{q:filter.trim()}:{}) };
    const q = useResource<Page<RecordDocument | Dossier>>(s => kind === 'documents' ? records!.documents(params, s) : records!.dossiers(params, s), JSON.stringify(['records', kind, params, epoch]));
    const rows = q.data?.items ?? [];
    const creatable = can(me, kind === 'documents' ? 'DOCUMENT_CREATE' : 'DOSSIER_CREATE', scope);
    // « ?nouveau=1 » (actions rapides de l’accueil) ouvre le formulaire ; l’adresse est nettoyée pour qu’un rechargement ne le rouvre pas
    const params0 = new URLSearchParams(usePath().split('?')[1]);
    const asked = params0.get('nouveau') === '1';
    const askedPaper = kind === 'documents' && params0.get('papier') === '1';
    useEffect(() => {
        if (!asked && !askedPaper) return;
        if (creatable) { setPaper(askedPaper); setCreate(true); }
        navigate('/app/' + kind, { replace: true });
    }, [asked, askedPaper, creatable, kind]);
    const closeCreate = () => { setCreate(false); setPaper(false); };
    return <><PageHead eyebrow="DOCUMENTS ET DOSSIERS" title={m.name} description={m.description}>
        {creatable && kind === 'documents' &&
            <button className="btn secondary" onClick={() => { setPaper(true); setCreate(true); }}><Icon name="scanner" size={18}/>Numériser un document papier</button>}
        {creatable && <button className="btn primary" onClick={() => { setPaper(false); setCreate(true); }}>
            <Icon name="plus" size={18}/>Ajouter {kind === 'documents' ? 'un document' : 'un dossier'}</button>}
    </PageHead>
        <div className="panel"><div className="table-toolbar"><div className="input-icon search-box"><Icon name="search"/><input aria-label={'Filtrer ' + m.name} maxLength={200} placeholder="Rechercher un titre ou une référence…" value={filter} onChange={e => {setFilter(e.target.value);setPage(0);}}/></div><div className="toolbar-right" style={{flexWrap:"wrap"}}>{filter&&<button className="btn small secondary" onClick={()=>{setFilter('');setPage(0);}}>Effacer la recherche</button>}<button className="icon-btn" aria-label="Actualiser la liste" onClick={q.refresh}><Icon name="refresh" size={18}/></button></div></div>
        {q.loading ? <Busy /> : q.error ? <div className="panel-padding"><ErrorNotice error={q.error} onRetry={q.refresh}/></div> : <><div className="table-scroll"><table><thead><tr><th>Intitulé</th><th>Cote</th><th>Rattachement</th><th>Statut archivistique</th><th>Confidentialité</th><th><span className="sr-only">Consulter</span></th></tr></thead><tbody>{rows.map(x => <tr key={x.id}><td><button className="record-name" onClick={() => navigate('/app/' + kind + '/' + x.id)}><span className={'table-avatar ' + kind}><Icon name={m.icon} size={19}/></span><strong>{x.title}</strong></button></td><td><code>{x.reference}</code></td><td><EntityName kind="institutions" id={x.institutionId}/></td><td><Badge value={x.archivalStatus}/></td><td><Badge value={x.confidentiality}/></td><td><button className="icon-btn" aria-label={'Ouvrir ' + x.title} onClick={() => navigate('/app/' + kind + '/' + x.id)}><Icon name="chevron" size={17}/></button></td></tr>)}</tbody></table></div>{!rows.length && <Empty title={filter ? 'Aucun résultat dans ce périmètre' : 'Aucune ressource dans ce périmètre'} description={filter ? 'La recherche couvre toutes les pages autorisées. Modifiez la recherche ou le périmètre.' : 'Les éléments créés apparaîtront ici.'}/>}<Pagination page={page} hasMore={q.data!.hasMore} count={q.data!.items.length} onChange={setPage}/></>}
        </div>
        <p className="page-note"><Icon name="shield" size={15}/>Recherche sur toutes les pages, selon vos droits et la confidentialité des notices.</p>
        {create && (kind === 'documents'
            ? <AddDocumentDialog onClose={closeCreate} onChanged={q.refresh} paper={paper ? {} : undefined}/>
            : <RecordForm onClose={closeCreate} onCreated={() => { q.refresh(); closeCreate(); }}/>)}</>;
}

function AuditPanel({ objectType, objectId }: {
    objectType: string;
    objectId: string;
}) {
    const { me, audit, epoch } = useSession();
    const [page, setPage] = useState(0);
    const [selected, setSelected] = useState<AuditEvent | null>(null);
    const size = 20;
    const canRead = can(me, 'AUDIT_READ', {});
    const q = useResource(s => audit!.objectEvents(objectType, objectId, page, size, s), 'object-audit:' + objectType + objectId + page + epoch);
    if (!canRead)
        return null;
    const rows = q.data?.items ?? [];
    return <section className="panel"><div className="section-heading"><h3>Journal</h3></div>
        {q.loading ? <Busy /> : q.error ? <ErrorNotice error={q.error} onRetry={q.refresh}/> : rows.length ? <><AuditEventsTable rows={rows} onSelect={setSelected}/><Pagination page={page} hasMore={q.data!.hasMore} count={rows.length} onChange={setPage}/></> : <Empty title="Aucun événement journalisé" icon="clock"/>}
        {selected && <AuditDetailDialog event={selected} onClose={() => setSelected(null)}/>}
    </section>;
}

const METADATA_ANCHOR='fiche-metadonnees';
const showMetadata=()=>document.getElementById(METADATA_ANCHOR)?.scrollIntoView({behavior:'smooth',block:'start'});

export function RecordDetailPage({ kind, id }: {kind: RecordCatalog; id: string;}) {
    const { me, records, epoch } = useSession();
    const q = useResource<RecordDocument | Dossier>(s => kind === 'documents' ? records!.document(id, s) : records!.dossier(id, s), 'record-detail:' + kind + id + epoch);
    const [reclassifying, setReclassifying] = useState(false);
    const [creatingChild, setCreatingChild] = useState(false);
    // « Mon travail » ouvre la fiche directement sur les fichiers quand c'est là qu'il faut agir
    const [tab,setTab] = useState(()=>new URLSearchParams(location.search).get('onglet')==='fichiers'?'files':'description');
    // un fichier ajouté ou validé depuis l'en-tête : l'onglet affiché se relit
    const [revision,setRevision] = useState(0);
    const [metadataSaves,setMetadataSaves] = useState(0);
    if (q.loading) return <Busy />;
    if (q.error) return <ErrorNotice error={q.error} onRetry={q.refresh}/>;
    const e=q.data!;
    const isDocument=kind==='documents';
    // après un versement, l'institution d'archives agit sur le document et le service versant le consulte
    const holder=isDocument?(e as RecordDocument).holderInstitutionId??null:null;
    const scope={institutionId:e.institutionId,departmentId:e.departmentId,holderInstitutionId:holder};
    const managing=holder?{institutionId:holder,departmentId:null}:{institutionId:e.institutionId,departmentId:e.departmentId};
    // une saisie annulée se lit seulement : le serveur refuse toute écriture
    const cancelled=isDocument&&entryCancelled(e);
    const allowed=(permission:string,national=false)=>
        (!cancelled||permission.endsWith('_READ'))&&can(me,permission,national?{}:scope);
    const available=[
      {id:'description',label:isDocument?'Description':'Contenu',show:true},
      {id:'files',label:'Fichiers & versions',show:!cancelled&&isDocument&&allowed('DOCUMENT_READ')},
      {id:'workflow',label:'Traitement',show:!cancelled&&isDocument&&allowed('WORKFLOW_READ')},
      {id:'rights',label:'Accès & diffusion',show:!cancelled&&isDocument&&(allowed('RIGHTS_READ',true)||allowed('PUBLICATION_READ'))},
      {id:'preservation',label:'Conservation',show:!cancelled && isDocument && documentPreservationVisible(me, scope)},
      {id:'history',label:'Historique',show:allowed('AUDIT_READ',true)}
    ].filter(x=>x.show);
    const current=available.some(x=>x.id===tab)?tab:'description';
    // les gestes rares d'un document tiennent derrière « Autres actions » ; le geste à faire maintenant est dans l'en-tête de la fiche
    const canCorrect=isDocument&&allowed('DOCUMENT_CORRECT');
    const canCancelEntry=isDocument&&e.businessStatus==='BROUILLON'&&allowed('DOCUMENT_CORRECT');
    const canReclassify=isDocument&&classificationEditable(e)&&allowed('DOCUMENT_CLASSIFY')&&allowed('CLASSIFICATION_READ');
    const otherActions=canCorrect||canCancelEntry||canReclassify;
    // le type que la lecture du texte propose : montré à qui peut lire la fiche (le serveur ajoute le droit de lire le texte)
    const showTypeProposal=isDocument&&!cancelled&&allowed('DOCUMENT_READ');
    const nextRights={ingest:allowed('FILE_INGEST'),validate:allowed('FILE_VALIDATE_MASTER'),
      finish:allowed('VERSION_SEAL')&&allowed('DOCUMENT_CLOSE'),retention:available.some(x=>x.id==='preservation')};
    const fields:[string,unknown][]=[['Référence interne',e.reference],['Institution',<EntityName kind="institutions" id={e.institutionId}/>],['Département',<EntityName kind="departments" id={e.departmentId}/>],['Statut métier',e.businessStatus],['Classement',<ClassificationName id={e.classificationNodeId} institutionId={e.institutionId}/>],...(isDocument?[
        ['Type documentaire',<DocumentTypeName id={(e as RecordDocument).typeDocumentId}/>],['Dossier',(e as RecordDocument).dossierId?<DossierLink id={(e as RecordDocument).dossierId!}/>:null],['Diffusion',(e as RecordDocument).distributionStatus],['Origine',({ CREE: 'Créé', RECU: 'Reçu', IMPORTE: 'Importé', NUMERISE: 'Numérisé', VERSE: 'Versé' } as Record<string, string>)[(e as RecordDocument).origin ?? ''] ?? (e as RecordDocument).origin],['Institution détentrice',(e as RecordDocument).holderInstitutionId ? <EntityName kind="institutions" id={(e as RecordDocument).holderInstitutionId!}/> : null],['Transféré le',formatDate((e as RecordDocument).transferredAt)]
      ]:[['Ouvert le',formatDate((e as Dossier).openedOn)],['Clos le',formatDate((e as Dossier).closedOn)]]) as [string,unknown][]];
    return <RecordWorkspaceProvider scope={scope} key={kind+id+epoch}>
      <button className="back-link" onClick={()=>navigate('/app/'+kind)}>← Retour aux {recordMeta[kind].name.toLowerCase()}</button>
      <PageHead eyebrow="ARCHIVES · FICHE DOCUMENTAIRE" title={e.title} description={e.reference}>
        {!isDocument && <DossierCloseButton dossier={e as Dossier} onChanged={q.refresh} />}
        {otherActions&&<ActionsMenu>{close=><>
          {canCorrect&&<DocumentCorrectionButton documentId={id} onChanged={q.refresh}/>}
          {canCancelEntry&&<CancelEntryButton documentId={id} onChanged={q.refresh}/>}
          {canReclassify&&<button className="btn secondary" onClick={()=>{close();setReclassifying(true);}}>Reclasser</button>}
        </>}</ActionsMenu>}
      </PageHead>
      <div className="f3-status-summary"><span>Cycle archivistique <Badge value={e.archivalStatus}/></span><span>Confidentialité <Badge value={e.confidentiality}/></span></div>
      {cancelled&&<Notice tone="warning">Saisie annulée : cette fiche est gardée pour trace et ne se modifie plus.</Notice>}
      {holder&&<DocumentHolderNotice holderId={holder} transferredAt={(e as RecordDocument).transferredAt}
          manages={can(me,'DOCUMENT_READ',managing)}/>}
      {isDocument&&!cancelled&&allowed('DOCUMENT_READ')&&<DocumentNextStep document={e as RecordDocument} rights={nextRights}
          canRead={allowed('FILE_CONTENT_DOWNLOAD')} goTo={setTab} onFilesChanged={()=>setRevision(n=>n+1)} onFinished={q.refresh}/>}
      <Tabs label="Rubriques de la fiche" items={available} value={current} onChange={setTab}/>
      <section key={revision} role="tabpanel" id="f3-active-tab-panel" className="f3-tab-panel" aria-label={available.find(x=>x.id===current)?.label}>
      {current==='description'&&<DescriptionTab dossier={isDocument?null:e as Dossier} onChanged={q.refresh}
          mayAddDocument={allowed('DOCUMENT_CREATE')} mayAddFolder={allowed('DOSSIER_CREATE')}
          mayEdit={allowed('DOSSIER_DESCRIPTION_UPDATE')} onCreateFolder={()=>setCreatingChild(true)}>
        {showTypeProposal&&<DocumentTypeProposalCard documentId={id} version={(e as RecordDocument).versionLock} onChanged={q.refresh}/>}
        {showTypeProposal&&<DocumentTypeFollowUpsCard documentId={id} version={(e as RecordDocument).versionLock} refreshKey={metadataSaves}
            onChanged={q.refresh} onFillMetadata={showMetadata} onShowCircuit={()=>setTab('workflow')}/>}
        <section className="panel f3-preview-description"><div className="section-heading"><h3>Description et contexte</h3>{descriptionEditable(e) && allowed(isDocument ? 'DOCUMENT_DESCRIPTION_UPDATE' : 'DOSSIER_DESCRIPTION_UPDATE') && <RecordDescriptionButton kind={kind} id={id} onChanged={q.refresh} />}</div>{e.description && <p style={{ whiteSpace: 'pre-wrap' }}>{e.description}</p>}{!isDocument && (e as Dossier).subject && <p><strong>Objet : </strong>{(e as Dossier).subject}</p>}<dl className="f3-description-list">{fields.map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v===null||v===undefined||v===''?'—':React.isValidElement(v)?v:String(v)}</dd></div>)}</dl><details className="f3-contract-details"><summary>Identifiants techniques</summary><CopyId value={id}/>{isDocument&&<p>Verrou de version : {(e as RecordDocument).versionLock}</p>}</details></section>
        {isDocument&&allowed('DOCUMENT_READ')&&<DocumentCorrectionHistory documentId={id} version={(e as RecordDocument).versionLock}/>}
        {!cancelled&&allowed('CLASSIFICATION_READ')&&<ClassificationSuggestionsPanel kind={kind} id={id} canAccept={allowed(isDocument?'DOCUMENT_CLASSIFY':'DOSSIER_DESCRIPTION_UPDATE')} onChanged={q.refresh}/>}
        {isDocument&&<DocumentCaptureContext documentId={id}/>}
        {isDocument&&<ArchivalConcordancePanel documentId={id}/>}
        {isDocument&&<DocumentArchivalPanel document={e as RecordDocument} canEdit={allowed('DOCUMENT_DESCRIPTION_UPDATE')} onChanged={q.refresh}/>}
        {isDocument&&<DocumentRelationsPanel document={e as RecordDocument} canEdit={allowed('DOCUMENT_DESCRIPTION_UPDATE')}/>}
        {isDocument&&allowed('DOCUMENT_READ')&&<DocumentFormPanel documentId={id} canEdit={allowed('DOCUMENT_DESCRIPTION_UPDATE')&&!(e as RecordDocument).destroyed}/>}
        {isDocument&&allowed('DOCUMENT_READ')&&<KeywordsPanel kind="DOCUMENT" objectId={id} institutionId={e.institutionId} canEdit={allowed('DOCUMENT_DESCRIPTION_UPDATE')&&!(e as RecordDocument).destroyed}/>}
        {!isDocument&&allowed('DOSSIER_READ')&&<KeywordsPanel kind="DOSSIER" objectId={id} institutionId={e.institutionId} canEdit={allowed('DOSSIER_DESCRIPTION_UPDATE')}/>}
        {!cancelled&&isDocument&&allowed('DOCUMENT_METADATA_READ')&&<div id={METADATA_ANCHOR}>
            <MetadataPanel documentId={id} onSaved={()=>setMetadataSaves(n=>n+1)}/></div>}
        {!cancelled&&isDocument&&allowed('DOCUMENT_READ')&&<details className="f3-contract-details"><summary>Acteurs du document</summary><ActorsPanel documentId={id} document={e as RecordDocument}/></details>}
      </DescriptionTab>}
      {current==='files'&&<><VersionsPanel documentId={id} goTo={setTab}/>{isDocument&&allowed('DOCUMENT_READ')&&<SignaturesPanel documentId={id} canEdit={allowed('DOCUMENT_DESCRIPTION_UPDATE')} destroyed={!!(e as RecordDocument).destroyed}/>}</>}
      {current==='workflow'&&<WorkflowPanel documentId={id}/>}
      {current==='rights'&&<>{allowed('RIGHTS_READ',true)&&<RightsPanel documentId={id} institutionId={isDocument?managing.institutionId:undefined} destroyed={isDocument&&!!(e as RecordDocument).destroyed}/>} {allowed('PUBLICATION_READ')&&<><Notice>L’aperçu gratuit est disponible dans le portail, rubrique Documents publiés : premières 20 % des pages, puis compte et paiement pour la lecture intégrale. Aucun téléchargement. Il exige une publication PUBLIC, une confidentialité PUBLIC, des données personnelles déclarées AUCUNE et un fichier vérifié. Les restrictions ou occultations actives ferment cet accès.</Notice><PublicationPanel documentId={id} confidentiality={e.confidentiality} documentVersion={e.versionLock} institutionId={e.institutionId} departmentId={e.departmentId} holderInstitutionId={holder} onPublished={q.refresh}/></>}</>}
      {current==='preservation'&&<>{isDocument&&allowed('RETENTION_REVIEW')&&<DocumentIntermediateNotice documentId={id}/>}{isDocument&&allowed('RETENTION_REVIEW')&&<DocumentTransferNotice documentId={id}/>}{isDocument&&allowed('RETENTION_REVIEW')&&<DocumentSamplingNotice documentId={id}/>}{allowed('RETENTION_REVIEW')&&<RetentionPanel documentId={id} dossierId={isDocument ? (e as RecordDocument).dossierId : null} businessStatus={e.businessStatus} onDocumentChanged={q.refresh}/>}{allowed('LEGAL_HOLD_MANAGE')&&<LegalHoldsPanel documentId={id} institutionId={managing.institutionId} departmentId={managing.departmentId}/>} {isDocument&&(allowed('DISSEMINATION_READ')||allowed('DISSEMINATION_MANAGE'))&&<ArkPanel objectType="DOCUMENT" objectId={id} institutionId={managing.institutionId} canManage={allowed('DISSEMINATION_MANAGE')}/>} {isDocument&&allowed('PRESERVATION_EVENT_READ')&&<DocumentPremisPanel documentId={id} reference={e.reference} canManage={allowed('PRESERVATION_EVENT_MANAGE')} canExport={allowed('PRESERVATION_PACKAGE_EXPORT')}/>} {allowed('HERITAGE_READ',true)&&<HeritagePanel documentId={id}/>}</>}
      {current==='history'&&allowed('AUDIT_READ',true)&&<AuditPanel objectType={isDocument?'DOCUMENT':'DOSSIER'} objectId={id}/>}
      </section>
      {creatingChild&&<RecordForm parent={e as Dossier} onClose={()=>setCreatingChild(false)} onCreated={data=>{setCreatingChild(false);navigate('/app/dossiers/'+data.id);}}/>}
      {reclassifying&&<ReclassifyDialog documentId={id} institutionId={e.institutionId} currentNodeId={isDocument?(e as RecordDocument).classificationNodeId:null} onClose={()=>setReclassifying(false)} onSuccess={q.refresh}/>}
    </RecordWorkspaceProvider>;
}
