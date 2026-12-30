/** Isolated OZG-226 candidate. Injected adapters only; no browser, provider or fetch access here. */
import { buildGa4Receipt, readAnalyticsReceipt, type Ga4Receipt } from './analytics-receipt.ts';
import type { OrderView } from './receipt-order-binding.ts';
import type { IdentityHashes } from './analytics-identity.ts';
type PurchaseOrder = Pick<OrderView, 'id' | 'number' | 'outcome' | 'total' | 'currency' | 'test' | 'analyticsReceipt'>;

export const LEGACY_KEY = 'bk-ad-purchases';
export const ATTEMPT_KEY = 'bk-ad-purchase-attempts-v2'; // candidate key, cookie disclosure review before live
const GA4=1, PIXEL=2, CAPI=4, ALL=7, MAX=20;

type Consent = { analytics: boolean; marketing: boolean } | null;
type Storage = { getItem(key:string): string|null; setItem(key:string,value:string): void };
export type GooglePurchase = Ga4Receipt & { transaction_id: string };
export type PixelPurchase = {currency:string; value:number; content_ids:string[]; content_type:'product'; contents:{id:string;quantity:number}[]; num_items:number};
export type CapiRequest = {eventId:string;user:Record<string,never>;fbp:string;fbc:string;url:string};
export type Ports = {
  storage: Storage; consent(): Consent;
  google(data:GooglePurchase, identity?:IdentityHashes): void;
  googleIdentity?(order:PurchaseOrder): Promise<IdentityHashes|null>;
  pixel(data:PixelPurchase,eventId:string): void;
  capi(data:CapiRequest): void | Promise<unknown>; // actual adapter would POST same-origin existing /api/conversion
  whenPixelReady(callback:()=>void): void;
  schedule(callback:()=>void, ms:number): void;
  matchContext(): {fbp:string;fbc:string;url:string};
};

const validNumber = (s:unknown): s is string => typeof s==='string' && s.length>0 && s.length<=128;
const eligible = (o:PurchaseOrder|null): o is PurchaseOrder => !!o && Number.isSafeInteger(o.id) && o.id>0 &&
  validNumber(o.number) && o.test===false && ['paid','accepted','bank'].includes(o.outcome) &&
  Number.isSafeInteger(o.total) && o.total>=0 && typeof o.currency==='string' && o.currency.length>0;

function load(store:Storage,key:string): unknown {
  try { return JSON.parse(store.getItem(key)??'null'); } catch { return null; }
}
function legacy(store:Storage): string[] {
  const raw=load(store,LEGACY_KEY);
  return Array.isArray(raw)?raw.filter(validNumber).slice(-MAX):[];
}
function v2(store:Storage): [string,number][] {
  const raw=load(store,ATTEMPT_KEY);
  if (!Array.isArray(raw)) return [];
  return raw.filter((row):row is [string,number]=> Array.isArray(row) && row.length===2 && validNumber(row[0]) &&
    Number.isInteger(row[1]) && row[1]>0 && row[1]<=ALL).slice(-MAX);
}
function write(store:Storage,key:string,value:unknown): void {
  try { store.setItem(key,JSON.stringify(value)); } catch { /* best effort */ }
}

export function makePurchaseAttempts(ports:Ports) {
  let order:PurchaseOrder|null=null, generation=0, identityEpoch=0, marketingWasAllowed=false;
  const memory=new Map<string,number>();
  const pending=new Set<string>();
  function mask(number:string):number {
    // A historical legacy-only marker cannot distinguish which channels ran: suppress all.
    // A v2 record (or current in-memory record) is authoritative for independent lane attempts.
    const local=memory.get(number)??0;
    const saved=v2(ports.storage).filter(row=>row[0]===number).reduce((m,row)=>m|row[1],0);
    return local||saved ? local|saved : legacy(ports.storage).includes(number)?ALL:0;
  }
  function mark(number:string, lane:number):boolean {
    const prior=mask(number);
    if (prior&lane) return false;
    const next=prior|lane;
    memory.delete(number); memory.set(number,next);
    while(memory.size>MAX) memory.delete(memory.keys().next().value!);
    // Record lane first, then conservative old-reader rollback marker.
    const rows=v2(ports.storage).filter(row=>row[0]!==number);
    write(ports.storage,ATTEMPT_KEY,[...rows,[number,next]].slice(-MAX));
    write(ports.storage,LEGACY_KEY,[...legacy(ports.storage).filter(n=>n!==number),number].slice(-MAX));
    return true;
  }
  function isCurrent(token:number): boolean { return token===generation && eligible(order); }
  function launch(token:number, lane:number, effect:(current:PurchaseOrder)=>void):void {
    if (!isCurrent(token) || !eligible(order)) return;
    const choices=ports.consent();
    const allowed=lane===GA4?!!choices&&(choices.analytics||choices.marketing):!!choices?.marketing;
    if (!allowed || !mark(order.number,lane)) return;
    try { effect(order); } catch { /* attempted, not an acknowledged delivery */ }
  }
  function projectPixel(current:PurchaseOrder): PixelPurchase {
    const receipt=readAnalyticsReceipt(current.analyticsReceipt,{total:current.total,currency:current.currency});
    const lines=receipt?.items??[];
    return { currency:current.currency,value:current.total/100,content_ids:lines.map(line=>line.itemId),content_type:'product',
      contents:lines.map(line=>({id:line.itemId,quantity:line.quantity})),num_items:lines.reduce((sum,line)=>sum+line.quantity,0) };
  }
  function queue(token:number,lane:number,number:string):void {
    const key=token+':'+lane;
    if (pending.has(key) || mask(number)&lane) return;
    pending.add(key);
    try {
      ports.whenPixelReady(()=>{
        if (!isCurrent(token) || !ports.consent()?.marketing) { pending.delete(key); return; }
        if (lane===PIXEL) {
          pending.delete(key);
          launch(token,PIXEL,current=>ports.pixel(projectPixel(current),'purchase-'+current.number));
        } else {
          try {
            ports.schedule(()=>{
              pending.delete(key);
              launch(token,CAPI,current=>{
                // No legacy checkout snapshot hashes. The server re-reads gross/currency/order ID.
                const match=ports.matchContext();
                Promise.resolve(ports.capi({eventId:'purchase-'+current.number,user:{},fbp:match.fbp,fbc:match.fbc,url:match.url})).catch(()=>{});
              });
            },1500);
          } catch { pending.delete(key); }
        }
      });
    } catch { pending.delete(key); }
  }
  function update(next:PurchaseOrder|null):void {
    const nextIsEligible=eligible(next);
    const same=nextIsEligible && !!order && next.id===order.id && next.number===order.number;
    if (!same) {generation++;identityEpoch++;pending.clear();}
    order=nextIsEligible?next:null;
    if (!eligible(order)) return;
    const token=generation;
    const choices=ports.consent();
    const marketing=!!choices?.marketing;
    if (marketing!==marketingWasAllowed) {identityEpoch++;marketingWasAllowed=marketing;}
    // No receipt: do not mark GA4 at all. A request already in flight cannot contribute
    // matching hashes after consent changes or the order binding changes.
    const projection=buildGa4Receipt(order.analyticsReceipt,{total:order.total,currency:order.currency});
    if (projection&&choices&&(choices.analytics||choices.marketing)) {
      const dispatch=(identity?:IdentityHashes)=>{
        if (!isCurrent(token)||!eligible(order)) return;
        const latest=buildGa4Receipt(order.analyticsReceipt,{total:order.total,currency:order.currency});
        if (!latest) return;
        launch(token,GA4,current=>ports.google({...latest,transaction_id:current.number},ports.consent()?.marketing?identity:undefined));
      };
      const key=token+':google-identity';
      if (marketing&&ports.googleIdentity&&!(mask(order.number)&GA4)) {
        if (!pending.has(key)) {
          const epoch=identityEpoch;
          pending.add(key);
          Promise.resolve(ports.googleIdentity(order)).then(identity=>{
            if (isCurrent(token)) dispatch(epoch===identityEpoch&&ports.consent()?.marketing?identity??undefined:undefined);
          },()=>{if(isCurrent(token))dispatch();}).finally(()=>pending.delete(key));
        }
      } else dispatch();
    }
    if (choices?.marketing) { queue(token,PIXEL,order.number); queue(token,CAPI,order.number); }
  }
  return { update, refresh:()=>update(order), dispose:()=>update(null) };
}
