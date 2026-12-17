import type { Page } from '../core/types';
import type { Transport } from '../core/http';
import { uuid } from '../core/validation';
import { isConnectorAddress } from '../core/scannerLink';
import type { ImportableRole } from '../core/userImport';
export type ImportKind = 'INSTITUTIONS'|'DEPARTMENTS'|'DOSSIERS'|'DOCUMENTS'|'ARCHIVES_PHYSIQUES';
export interface ImportIssue { row:number; field:string; code:string; message:string }
export interface ImportPreview { id:string; context:{kind:ImportKind;institutionId:string|null;departmentId:string|null}; sourceSha256:string; state:string; expiresAt:string; valid:boolean; rows:{number:number;values:Record<string,string>;issues:ImportIssue[]}[]; created:{row:number;reference:string;id:string;initialVersionId:string|null;fileName:string|null}[] }
export interface ExtractionCandidate { field:string;value:string;page:number|null;evidence:string;source:string;ruleStrength:string;rule:string;requiresReview:boolean }
export interface Extraction {id:string;fileId:string;documentId:string;state:string;sourceSha256:string;documentVersion:number;options:{ocr:string;language:string};errorCode:string|null;result:null|{technical:Record<string,unknown>;text:string;pages:Record<string,unknown>[];candidates:ExtractionCandidate[];warnings:string[]};review:Record<string,unknown>|null}
export interface ExtractionReview {expectedDocumentVersion:number;accept:boolean;applyTitle:boolean;title:string|null;applyDate:boolean;documentDate:string|null;publishVerifiedText:boolean;reason:string;correctedText?:string|null}
export interface Capabilities {importsEnabled:boolean;extractionEnabled:boolean;workerEnabled:boolean;maxImportBytes:number;maxImportRows:number;userLoginsCreated?:boolean}
export type { ImportableRole };
/** Le mot de passe provisoire d'un compte importé : donné par la seule confirmation, jamais redemandable. */
/** `temporaryPassword` est absent quand les accès partent par courriel à la personne. */
export interface IssuedLogin {row:number;name:string;email:string;temporaryPassword:string|null}
export type UserImportPreview = ImportPreview & {logins?:IssuedLogin[]};
export type AcquisitionOperationType = 'IMPORT'|'EXTRACTION';
export interface AcquisitionOperation { id:string;type:AcquisitionOperationType;kind:string|null;state:string;createdAt:string;updatedAt:string;
    institutionId:string|null;departmentId:string|null;institutionName:string|null;label:string;reference:string|null;documentId:string|null;
    rowCount:number|null;createdCount:number|null;valid:boolean|null;expiresAt:string|null;errorCode:string|null;canResume:boolean }
export interface AcquisitionEvent { id:string;action:string;occurredAt:string;performedBy:string;reason:string|null;decision:string|null;resultCode:string|null }
export interface AcquisitionHistoryFilters { type?:AcquisitionOperationType|'';state?:string;q?:string;from?:string;to?:string;institutionId?:string;departmentId?:string;page?:number }


export class AcquisitionApi {
  constructor(readonly transport:Transport){}
  operations(filters:AcquisitionHistoryFilters,signal?:AbortSignal) {
    const query=new URLSearchParams({page:String(filters.page??0),size:'20'});
    for(const [key,value] of Object.entries(filters))if(key!=='page'&&value!==undefined&&value!=='')query.set(key,String(value));
    return this.transport.request<Page<AcquisitionOperation>>('/acquisition/history?'+query,{signal});
  }
  async operationEvents(type:AcquisitionOperationType,id:string,page:number,signal?:AbortSignal) {
    return this.transport.request<Page<AcquisitionEvent>>('/acquisition/history/'+type+'/'+uuid(id)+'?page='+page+'&size=20',{signal});
  }
  capabilities(signal?:AbortSignal){return this.transport.request<Capabilities>('/acquisition/capabilities',{signal});}
  /** Le serveur envoie à la personne connectée, à sa seule adresse, le code que son connecteur lui a remis sous cette référence. */
  pairingMail(ref:string,signal?:AbortSignal){
    const options={method:'POST' as const,body:{ref},signal,idempotencyKey:'scanner-pairing:'+ref};
    return this.transport.request<PairingMailResult>('/scanner-pairing/mail',options);
  }
  userRoles(institutionId:string,signal?:AbortSignal){return this.transport.request<ImportableRole[]>('/acquisition/imports/user-roles?institutionId='+uuid(institutionId),{signal});}
  /** Sans délai maximal : chaque compte demande un échange avec le fournisseur d'identité. */
  commitUsers(item:ImportPreview){return this.transport.request<UserImportPreview>(`/acquisition/imports/${uuid(item.id)}/commit`,{method:'POST',body:{expectedSha256:item.sourceSha256},idempotencyKey:'commit:'+item.id,patient:true});}
  preview(file:File,fields:Record<string,string>,key:string){if(!this.transport.upload)throw new Error('Dépôt indisponible.');return this.transport.upload<ImportPreview>('/acquisition/imports/preview',file,fields,key);}
  async import(id:string,signal?:AbortSignal){return this.transport.request<ImportPreview>('/acquisition/imports/'+uuid(id),{signal});}
  commit(item:ImportPreview){return this.transport.request<ImportPreview>(`/acquisition/imports/${uuid(item.id)}/commit`,{method:'POST',body:{expectedSha256:item.sourceSha256},idempotencyKey:'commit:'+item.id});}
  cancelImport(id:string){return this.transport.request<ImportPreview>(`/acquisition/imports/${uuid(id)}/cancel`,{method:'POST',idempotencyKey:'cancel:'+id});}
  csv(path:string){return this.transport.request<Blob>('/acquisition/imports/'+path,{responseType:'blob'});}
  extract(fileId:string,options:{ocr:string;language:string},key:string){return this.transport.request<Extraction>(`/acquisition/files/${uuid(fileId)}/extractions`,{method:'POST',body:options,idempotencyKey:key});}
  async extraction(id:string,signal?:AbortSignal){return this.transport.request<Extraction>('/acquisition/extractions/'+uuid(id),{signal});}
  review(item:Extraction,body:ExtractionReview,key:string){return this.transport.request<Extraction>(`/acquisition/extractions/${uuid(item.id)}/review`,{method:'POST',body,idempotencyKey:key});}
  cancelExtraction(id:string){return this.transport.request<Extraction>(`/acquisition/extractions/${uuid(id)}/cancel`,{method:'POST',idempotencyKey:'cancel:'+id});}
}
export interface ScannerProfile {
  id: string; name: string; sources: string[]; resolutions: number[]; pageSizes: string[]; colorModes: string[];
}
export interface ScannerSettings { profileId: string; source: string; dpi: number; pageSize: string; colorMode: string }
export interface ScannerJob {
  id: string; state: 'SCANNING' | 'READY' | 'FAILED'; error?: string | null;
  createdAt?: string; expiresAt?: string; sizeBytes?: number | null; settings?: Partial<ScannerSettings>;
}
export const scannerErrors: Record<string, string> = {
  CONNECTOR_ACCESS_DENIED: 'Code de jumelage expiré ou incorrect. Vérifiez aussi l’origine autorisée dans le connecteur.',
  SCANNER_BUSY: 'Une numérisation est déjà en cours. Actualisez les scans du poste pour la retrouver.',
  SCANNER_JOB_LIMIT: 'Quatre scans temporaires sont conservés. Libérez une copie dont vous n’avez plus besoin.',
  SCANNER_DRIVER_ERROR: 'Le pilote n’a pas terminé le scan. Vérifiez le câble ou le réseau, le papier et le profil NAPS2.',
  SCANNER_TIMEOUT: 'Le scanner n’a pas terminé dans le délai de trois minutes. Vérifiez l’appareil avant une nouvelle tentative.',
  SCANNER_FAILED: 'La numérisation a échoué. Vérifiez le scanner et son profil NAPS2.',
  SCANNER_OUTPUT_LIMIT: 'Le PDF est vide ou dépasse la limite de 50 Mio. Réduisez le nombre de pages.',
  SCANNER_OUTPUT_NOT_PDF: 'Le scanner n’a pas produit de PDF valide.',
  INVALID_SCAN_OPTIONS: 'Ces réglages ne sont pas autorisés pour ce profil de scanner.',
  SCAN_NOT_FOUND: 'Ce scan a expiré ou a été effacé du poste.',
  SCAN_REQUEST_EXPIRED: 'Cette demande a déjà été traitée et sa copie a expiré ou été effacée. Actualisez les scans du poste.',
  SCAN_REQUEST_CONFLICT: 'La même demande ne peut pas être relancée avec des réglages différents.',
  SCANNER_SESSION_LIMIT: 'La limite de cette session est atteinte. Terminez les dépôts avant de redémarrer le connecteur.',
  PAIRING_MAIL_DISABLED: 'L’envoi du code par e-mail n’est pas activé sur ce connecteur. Lisez le code dans la fenêtre du connecteur.',
  PAIRING_MAIL_RECIPIENT_REFUSED: 'Ce connecteur n’envoie pas de code à cette adresse e-mail. Lisez le code dans sa fenêtre.',
  PAIRING_MAIL_RATE_LIMITED: 'Un code vient d’être envoyé. Patientez une minute avant d’en demander un autre (dix par heure au plus).',
  PAIRING_MAIL_FAILED: 'Le connecteur n’a pas pu envoyer l’e-mail. Vérifiez son réglage du courrier ou lisez le code dans sa fenêtre.',
  PAIRING_RELAY_DISABLED: 'La remise du code au serveur n’est pas activée sur ce connecteur. Lisez le code dans sa fenêtre.',
  PAIRING_RELAY_RATE_LIMITED: 'Un code vient d’être demandé. Patientez quelques secondes avant d’en demander un autre.',
  PAIRING_RELAY_BUSY: 'Le serveur SNAE reçoit trop de demandes de jumelage. Réessayez dans un instant.',
  PAIRING_RELAY_FAILED:
    'Le connecteur n’a pas pu joindre le serveur SNAE. Vérifiez le réseau et son réglage, ou lisez le code dans sa fenêtre.',
  TOKEN_EXPIRED: 'Le code de ce connecteur a expiré. Relancez le connecteur pour en obtenir un nouveau.',
  AUTO_OPEN_DISABLED:
    'L’ouverture automatique n’est pas activée sur ce connecteur. Utilisez « Obtenir le code » ou lisez le code dans sa fenêtre.',
  OPEN_RATE_LIMITED: 'La page vient d’être ouverte. Patientez quelques secondes avant de recommencer.',
  OPEN_FAILED:
    'Le connecteur n’a pas pu ouvrir le navigateur de ce poste. Utilisez « Obtenir le code » ou lisez le code dans sa fenêtre.'
};
const connectorUnreachable = 'Connecteur inaccessible. Vérifiez son démarrage, son adresse, le certificat, l’origine autorisée et la permission réseau local du navigateur.';
/** Le connecteur est sur ce poste : 127.0.0.1 avec un port, en HTTPS (HTTP seulement depuis une interface locale en HTTP). */
export function connectorOrigin(base: string): string {
  const u = new URL(base);
  if (u.hostname !== '127.0.0.1' || u.username || u.password || u.pathname !== '/' || u.search || u.hash || !u.port)
    throw new Error('Connecteur local 127.0.0.1 avec port requis.');
  const localUi = ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname);
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && localUi && location.protocol === 'http:'))
    throw new Error('Le connecteur doit utiliser HTTPS hors développement local HTTP.');
  return u.origin;
}
/** Où est allé le courriel du code : `local` = serveur de courrier de ce poste (aucune vraie boîte), `remote` = parti vraiment. */
export type MailDelivery = 'local' | 'remote';
export interface PairingMailResult { sent: boolean; delivery: MailDelivery }
/** Un refus du connecteur, avec le code qu'il a donné : de quoi décider d'un repli sans lire la phrase. */
class ConnectorRefusal extends Error {
  constructor(readonly code: string) { super(scannerErrors[code] ?? 'Connecteur : ' + code); }
}
/**
 * Une demande au connecteur avant jumelage : la page n'a pas encore le code, donc rien n'est signé (le connecteur contrôle l'hôte
 * et l'origine) et aucune réponse ne le contient jamais.
 */
async function pairingRequest(
  base: string, path: '/pairing/mail' | '/pairing/request' | '/pairing/open' | '/pairing/claim', body: object, signal?: AbortSignal
): Promise<unknown> {
  const origin = connectorOrigin(base);
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) abort(); else signal?.addEventListener('abort', abort, {once: true});
  const timer = setTimeout(abort, 25000);
  try {
    const r = await fetch(origin + path, {
      method: 'POST', mode: 'cors', credentials: 'omit', redirect: 'error', cache: 'no-store', referrerPolicy: 'no-referrer',
      signal: controller.signal, headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)
    });
    if (!r.ok) {
      const problem = await r.json().catch(() => ({error: 'CONNECTOR_ERROR'}));
      throw new ConnectorRefusal(String(problem?.error ?? 'CONNECTOR_ERROR'));
    }
    return await r.json().catch(() => null);
  } catch (e) {
    if (signal?.aborted) throw e;
    if (controller.signal.aborted)
      throw new Error('Le connecteur n’a pas répondu à temps. Vérifiez qu’il est démarré, puis réessayez.', { cause: e });
    if (e instanceof TypeError) throw new Error(connectorUnreachable, { cause: e });
    throw e;
  } finally { clearTimeout(timer); signal?.removeEventListener('abort', abort); }
}
/**
 * Demande au connecteur d'envoyer son code de jumelage par e-mail à la personne connectée, avec son propre serveur de courrier.
 * La voie normale est `requestPairingRelay` : le courrier de l'application, réglé une fois pour tous les postes.
 */
export async function requestPairingMail(base: string, email: string, signal?: AbortSignal): Promise<MailDelivery> {
  const answer = await pairingRequest(base, '/pairing/mail', {email}, signal) as { delivery?: unknown } | null;
  return answer?.delivery === 'local' ? 'local' : 'remote';
}
/** Ce qu'un connecteur sans la remise au serveur répond à `/pairing/request` : ni activée (404), ni connue de lui (403 sans code). */
const relayAbsent = new Set(['PAIRING_RELAY_DISABLED', 'CONNECTOR_ACCESS_DENIED']);
/**
 * Fait remettre le code du connecteur au serveur SNAE, qui l'enverra à la personne connectée : le connecteur ne rend que la référence
 * de cette remise, jamais le code. `null` si ce connecteur ne sait pas le faire (on peut alors essayer son propre courrier).
 */
export async function requestPairingRelay(base: string, signal?: AbortSignal): Promise<string | null> {
  try {
    const answer = await pairingRequest(base, '/pairing/request', {}, signal) as { ref?: unknown } | null;
    if (typeof answer?.ref !== 'string' || !/^[A-Za-z0-9_-]{22,64}$/.test(answer.ref)) throw new Error('Réponse du connecteur invalide.');
    return answer.ref;
  } catch (e) {
    if (e instanceof ConnectorRefusal && relayAbsent.has(e.code)) return null;
    throw e;
  }
}
/**
 * Demande au connecteur d'ouvrir lui-même la page SNAE dans le navigateur de ce poste, déjà jumelée : le code part dans l'adresse ouverte
 * par le système, jamais dans la réponse, que cette page ne reçoit donc pas. Rend `false` si ce connecteur ne connaît pas la demande
 * (plus ancien) : on dit alors à la personne d'utiliser « Obtenir le code ».
 */
export async function requestPairingOpen(base: string, signal?: AbortSignal): Promise<boolean> {
  try {
    await pairingRequest(base, '/pairing/open', {}, signal);
    return true;
  } catch (e) {
    if (e instanceof ConnectorRefusal && e.code === 'CONNECTOR_ACCESS_DENIED') return false;
    throw e;
  }
}
/** Ce que le connecteur répond à une demande de connexion automatique : le code, « pas encore » (aucun scanner détecté) ou « non ». */
export type PairingClaim = { status: 'CODE'; code: string; address: string | null } | { status: 'WAIT' } | { status: 'OFF' };
/**
 * Demande au connecteur le code de jumelage, pour se connecter sans que la personne ait rien à faire. Le connecteur ne le remet que
 * si la connexion automatique est activée sur ce poste, que cette page est d'une origine qu'il autorise et qu'un scanner est détecté :
 * sinon `WAIT` (réessayer plus tard) ou `OFF` (désactivée, connecteur plus ancien, origine refusée : inutile de réessayer).
 */
export async function claimPairing(base: string, signal?: AbortSignal): Promise<PairingClaim> {
  try {
    const answer = await pairingRequest(base, '/pairing/claim', {}, signal) as { code?: unknown; address?: unknown } | null;
    if (typeof answer?.code !== 'string') return {status: 'OFF'};
    return {status: 'CODE', code: answer.code, address: isConnectorAddress(answer.address) ? answer.address : null};
  } catch (e) {
    if (!(e instanceof ConnectorRefusal)) throw e;
    return {status: e.code === 'NO_SCANNER_DETECTED' || e.code === 'CLAIM_RATE_LIMITED' ? 'WAIT' : 'OFF'};
  }
}
/** Ce que le connecteur voit des scanners branchés : `UNKNOWN` avant le premier contrôle, `ERROR` si le contrôle n'a pas abouti. */
export interface ScannerDetection {
  status: 'UNKNOWN' | 'PRESENT' | 'ABSENT' | 'ERROR';
  items: Array<{ name: string; driver: string }>;
  checkedAt: string | null;
}
/** Distinct ephemeral pairing token: never the application JWT, never persisted. */
export class ScannerClient {
  readonly base: string;
  constructor(base: string, private readonly token: string) {
    this.base = connectorOrigin(base);
    if (!/^[A-Za-z0-9_-]{40,100}$/.test(token)) throw new Error('Code de jumelage invalide.');
  }
  async request<T>(path: string, body?: unknown, method: 'GET' | 'POST' | 'DELETE' = 'GET', binary = false, signal?: AbortSignal): Promise<T> {
    if (!/^\/(health|profiles|devices|scans(?:\/[a-f0-9-]{36}(?:\/content)?)?)$/.test(path))
      throw new Error('Chemin du connecteur interdit.');
    const controller = new AbortController();
    const abort = () => controller.abort();
    if (signal?.aborted) abort(); else signal?.addEventListener('abort', abort, {once: true});
    const timer = setTimeout(abort, 20000);
    try {
      const r = await fetch(this.base + path, {method, mode: 'cors', credentials: 'omit', redirect: 'error', cache: 'no-store', referrerPolicy: 'no-referrer', signal: controller.signal,
        headers: {Authorization: 'Bearer ' + this.token, ...(body ? {'Content-Type': 'application/json'} : {})}, ...(body ? {body: JSON.stringify(body)} : {})});
      if (!r.ok) {const problem = await r.json().catch(() => ({error: 'CONNECTOR_ERROR'})); const code = String(problem.error); throw new Error(scannerErrors[code] ?? 'Connecteur : ' + code);}
      if (binary) {
        const blob = await r.blob();
        if (blob.type.split(';')[0] !== 'application/pdf' || !blob.size || blob.size > 50 * 1024 * 1024 || !(await blob.slice(0, 5).text()).startsWith('%PDF-'))
          throw new Error('Le connecteur n’a pas renvoyé un PDF valide de 50 Mio maximum.');
        return blob as T;
      }
      return await r.json() as T;
    } catch (e) {
      if (signal?.aborted) throw e;
      if (controller.signal.aborted) throw new Error('Le connecteur ne répond plus. Actualisez les scans du poste avant de relancer une demande.', { cause: e });
      if (e instanceof TypeError) throw new Error(connectorUnreachable, { cause: e });
      throw e;
    } finally {clearTimeout(timer); signal?.removeEventListener('abort', abort);}
  }
}
