import assert from 'node:assert/strict';
import test from 'node:test';
import { bindOrderResult, orderCookieId, type OrderView } from '../lib/receipt-order-binding.ts';
import { makePurchaseAttempts, LEGACY_KEY, ATTEMPT_KEY, type Ports, type GooglePurchase, type PixelPurchase, type CapiRequest } from '../lib/receipt-attempts.ts';

const receipt=()=>({version:1,currency:'UAH',merchandiseMinor:10001,shippingMinor:2000,taxMinor:500,feeMinor:-156,
  items:[{itemId:'502',quantity:3,netLineMinor:10001}]});
const legacyView=()=>({id:101,number:'A101',outcome:'paid',status:'processing',total:12345,currency:'UAH',method:'bk_fixture',methodTitle:'Fixture',
  test:false,online:true,installments:false,bankAccounts:[],redirect:null});
const bound=(extra:Record<string,unknown>={}):OrderView=>bindOrderResult({...legacyView(),analyticsReceipt:receipt(),...extra},101)!;
const cookie='101.wc_order_SYNTHETICA';

test('exact cookie source contract, no key in returned view',()=>{
  assert.equal(orderCookieId(cookie),101);
  for (const malformed of [undefined,'','0.wc_order_SYNTHETICA','101.bad','101.wc_order_x','101.wc_order_SYNTHETICA/foo','1000000000000.wc_order_SYNTHETICA']) assert.equal(orderCookieId(malformed),null);
  assert.deepEqual(bindOrderResult({...legacyView(),key:'secret-fixture',unknown:'not a wire field'},orderCookieId(cookie)),legacyView());
});
test('mismatched identity rejects response even if total/currency match',()=>{
  for(const id of [102,'101',null,0]) assert.equal(bindOrderResult({...legacyView(),id,analyticsReceipt:receipt()},101),null);
  assert.equal(bindOrderResult({...legacyView(),analyticsReceipt:receipt()},null),null);
});
test('valid receipt copied without changing any legacy UI field',()=>{
  const raw={...legacyView(),analyticsReceipt:receipt()};
  const read=bindOrderResult(raw,101)!;
  assert.deepEqual(read,raw);assert.notEqual(read.analyticsReceipt,raw.analyticsReceipt);
  const {analyticsReceipt:_,...ui}=read;assert.deepEqual(ui,legacyView());
});
test('missing/invalid optional receipt retains original bank UI and redirect',()=>{
  const ui={...legacyView(),outcome:'bank',status:'on-hold',bankAccounts:[{recipient:'Fixture',iban:'fixture',taxId:'fixture',bank:'Fixture',mfo:'fixture'}],redirect:'https://example.invalid/fixture'};
  for(const x of [undefined,null,{}, {...receipt(),private:'fixture'}, {...receipt(),feeMinor:0}, {...receipt(),currency:'USD'}]){
    assert.deepEqual(bindOrderResult({...ui,analyticsReceipt:x},101),ui);
  }
});

class MemoryStorage {
  values=new Map<string,string>(); reads:string[]=[]; writes:string[]=[];
  failRead=false;failWrite=false;
  getItem(key:string){this.reads.push(key);if(this.failRead)throw Error('storage');return this.values.get(key)??null;}
  setItem(key:string,value:string){this.writes.push(key);if(this.failWrite)throw Error('storage');this.values.set(key,value);}
}
function rig(storage=new MemoryStorage()){
  let consent:{analytics:boolean;marketing:boolean}|null=null, ready=false, now=0;
  const queue:(()=>void)[]=[],timers:{at:number;run:()=>void}[]=[],google:GooglePurchase[]=[],pixel:{data:PixelPurchase;id:string}[]=[],capi:CapiRequest[]=[];
  const ports:Ports={storage,consent:()=>consent,google:data=>{google.push(data)},pixel:(data,id)=>{pixel.push({data,id})},capi:data=>{capi.push(data)},
    whenPixelReady:cb=>{if(ready)cb();else queue.push(cb)},schedule:(run,ms)=>{timers.push({at:now+ms,run})},
    matchContext:()=>({fbp:'fixture-fbp',fbc:'fixture-fbc',url:'https://example.invalid/checkout/result'})};
  const instance=makePurchaseAttempts(ports);
  return {storage,ports,instance,google,pixel,capi,queue,timers,setConsent:(choices:typeof consent)=>{consent=choices},
    pixelReady:()=>{ready=true;queue.splice(0).forEach(cb=>cb())},
    advance:(ms:number)=>{now+=ms;for(let i=timers.length-1;i>=0;i--)if(timers[i].at<=now)timers.splice(i,1)[0].run()}};
}
const both={analytics:true,marketing:true},analytics={analytics:true,marketing:false},marketing={analytics:false,marketing:true},denied={analytics:false,marketing:false};
test('no consent or denied consent: no events, queues or writes',()=>{
  const r=rig(); r.instance.update(bound());r.setConsent(denied);r.instance.refresh();
  assert.equal(r.google.length+r.pixel.length+r.capi.length+r.queue.length+r.timers.length,0);assert.deepEqual(r.storage.writes,[]);
});
test('late consent on private authorized result: GA4 net and Meta gross, stable IDs',()=>{
  const r=rig(); r.instance.update(bound());r.setConsent(both);r.instance.refresh();r.pixelReady();r.advance(1499);
  assert.deepEqual(r.google,[{currency:'UAH',value:100.01,shipping:20,tax:5,items:[{item_id:'502',quantity:1,price:33.33},{item_id:'502',quantity:2,price:33.34}],transaction_id:'A101'}]);
  assert.deepEqual(r.pixel,[{id:'purchase-A101',data:{currency:'UAH',value:123.45,content_ids:['502'],content_type:'product',contents:[{id:'502',quantity:3}],num_items:3}}]);
  assert.deepEqual(r.capi,[]);r.advance(1);
  assert.deepEqual(r.capi,[{eventId:'purchase-A101',user:{},fbp:'fixture-fbp',fbc:'fixture-fbc',url:'https://example.invalid/checkout/result'}]);
  assert(!Object.hasOwn(r.capi[0],'value'));
});
test('analytics-only dispatches only Google; later marketing attempts other lanes',()=>{
  const r=rig();r.setConsent(analytics);r.instance.update(bound());r.pixelReady();r.advance(2000);
  assert.equal(r.google.length,1);assert.equal(r.pixel.length+r.capi.length,0);
  r.setConsent(both);r.instance.refresh();r.advance(1500);
  assert.deepEqual([r.google.length,r.pixel.length,r.capi.length],[1,1,1]);
});
test('marketing-only preserves existing Google-or-marketing decision',()=>{
  const r=rig();r.setConsent(marketing);r.instance.update(bound());r.pixelReady();r.advance(1500);
  assert.deepEqual([r.google.length,r.pixel.length,r.capi.length],[1,1,1]);
});
test('missing receipt permits Meta only, later valid receipt is not suppressed',()=>{
  const r=rig();r.setConsent(both);r.instance.update(bound({analyticsReceipt:undefined}));r.pixelReady();r.advance(1500);
  assert.deepEqual([r.google.length,r.pixel[0].data.value,r.capi.length],[0,123.45,1]);assert.deepEqual(r.pixel[0].data.contents,[]);
  r.instance.update(bound());r.advance(1500);
  assert.deepEqual([r.google.length,r.pixel.length,r.capi.length],[1,1,1]);
});
test('invalid receipt no GA4 attempt; browser storage never reads stale cart/hash snapshot',()=>{
  const storage=new MemoryStorage();storage.values.set('bk-ad-checkout',JSON.stringify({items:[{item_id:'WRONG-OLD-CART'}],user:{em:'WRONG-OLD-HASH'}}));
  const r=rig(storage);r.setConsent(both);r.instance.update(bound({analyticsReceipt:{...receipt(),merchandiseMinor:999}}));r.pixelReady();r.advance(1500);
  assert.equal(r.google.length,0);assert.deepEqual(r.pixel[0].data.contents,[]);assert.deepEqual(r.capi[0].user,{});
  assert(storage.reads.every(k=>k===LEGACY_KEY||k===ATTEMPT_KEY));
  r.instance.update(bound());assert.equal(r.google[0].items[0].item_id,'502');
});
test('revoked consent before Pixel-ready flush never dispatches or marks Meta lanes',()=>{
  const r=rig();r.setConsent(both);r.instance.update(bound());r.setConsent(analytics);r.pixelReady();r.advance(1500);
  assert.deepEqual([r.google.length,r.pixel.length,r.capi.length],[1,0,0]);assert.deepEqual(JSON.parse(r.storage.values.get(ATTEMPT_KEY)!),[['A101',1]]);
  r.setConsent(both);r.instance.refresh();r.advance(1500);assert.deepEqual([r.google.length,r.pixel.length,r.capi.length],[1,1,1]);
});
test('revoked consent during delayed CAPI timer does not consume CAPI attempt',()=>{
  const r=rig();r.setConsent(both);r.instance.update(bound());r.pixelReady();r.setConsent(analytics);r.advance(1500);
  assert.deepEqual([r.google.length,r.pixel.length,r.capi.length],[1,1,0]);assert.deepEqual(JSON.parse(r.storage.values.get(ATTEMPT_KEY)!),[['A101',3]]);
  r.setConsent(both);r.instance.refresh();r.advance(1500);assert.deepEqual([r.google.length,r.pixel.length,r.capi.length],[1,1,1]);
});
test('multiple hydrations/refreshes/duplicate queued callbacks do not create duplicate attempts',()=>{
  const r=rig();r.setConsent(both);r.instance.update(bound());r.instance.update(bound());r.instance.refresh();
  assert.equal(r.queue.length,2);r.pixelReady();r.instance.refresh();r.instance.refresh();assert.equal(r.timers.length,1);r.advance(1500);
  r.instance.update(bound());r.advance(1500);assert.deepEqual([r.google.length,r.pixel.length,r.capi.length],[1,1,1]);
});
test('separate coordinator reload reads v2 independent markers, legacy rollback marker stays',()=>{
  const storage=new MemoryStorage();const a=rig(storage);a.setConsent(analytics);a.instance.update(bound());
  assert.deepEqual(JSON.parse(storage.values.get(LEGACY_KEY)!),['A101']);
  const b=rig(storage);b.setConsent(both);b.instance.update(bound());b.pixelReady();b.advance(1500);
  assert.deepEqual([b.google.length,b.pixel.length,b.capi.length],[0,1,1]);assert.deepEqual(JSON.parse(storage.values.get(ATTEMPT_KEY)!),[['A101',7]]);
});
test('legacy historical purchase conservatively suppresses all lanes, no replay',()=>{
  const storage=new MemoryStorage();storage.values.set(LEGACY_KEY,'["A101"]');const r=rig(storage);r.setConsent(both);r.instance.update(bound());r.pixelReady();r.advance(1500);
  assert.deepEqual([r.google.length,r.pixel.length,r.capi.length],[0,0,0]);assert.deepEqual(storage.writes,[]);
});
test('corrupt marker payload and storage unavailable do not crash or duplicate within coordinator',()=>{
  const storage=new MemoryStorage();storage.values.set(LEGACY_KEY,'{}');storage.values.set(ATTEMPT_KEY,'malformed');storage.failRead=true;storage.failWrite=true;
  const r=rig(storage);r.setConsent(both);r.instance.update(bound());r.pixelReady();r.advance(1500);r.instance.refresh();r.advance(1500);
  assert.deepEqual([r.google.length,r.pixel.length,r.capi.length],[1,1,1]);
});
test('attempt rejection does not automatically replay or block another lane',()=>{
  const r=rig();r.ports.capi=()=>{throw Error('fixture only')};r.setConsent(both);r.instance.update(bound());r.pixelReady();r.advance(1500);r.instance.refresh();
  assert.deepEqual(JSON.parse(r.storage.values.get(ATTEMPT_KEY)!),[['A101',7]]);assert.equal(r.timers.length,0);
});
test('pending, failed and test order retain existing event exclusion',()=>{
  const r=rig();r.setConsent(both);
  for(const o of [bound({outcome:'pending'}),bound({outcome:'failed'}),bound({test:true})])r.instance.update(o);
  r.pixelReady();r.advance(1500);assert.deepEqual([r.google.length,r.pixel.length,r.capi.length],[0,0,0]);
});
test('accepted COD and bank retain purchase classification, not payment proof',()=>{
  for(const outcome of ['accepted','bank']){const r=rig();r.setConsent(both);r.instance.update(bound({outcome}));r.pixelReady();r.advance(1500);assert.deepEqual([r.google.length,r.pixel.length,r.capi.length],[1,1,1]);}
});
test('changing result before delayed callback invalidates stale order, new order independent',()=>{
  const r=rig();r.setConsent(both);r.instance.update(bound());r.pixelReady();assert.equal(r.timers.length,1);
  const another=bindOrderResult({...legacyView(),id:102,number:'A102',analyticsReceipt:{...receipt(),items:[{itemId:'603',quantity:3,netLineMinor:10001}]}},102)!;
  r.instance.update(another);r.advance(1500);
  assert.deepEqual(r.capi.map(c=>c.eventId),['purchase-A102']);assert.equal(r.google[1].items[0].item_id,'603');
});
test('unmount/dispose prevents queued Meta callback after result page leaves',()=>{
  const r=rig();r.setConsent(both);r.instance.update(bound());r.instance.dispose();r.pixelReady();r.advance(1500);
  assert.deepEqual([r.pixel.length,r.capi.length],[0,0]);
});
test('new order with same total but different saved lines cannot read previous cart',()=>{
  const r=rig();r.setConsent(analytics);r.instance.update(bound());
  const another=bindOrderResult({...legacyView(),id:102,number:'A102',analyticsReceipt:{...receipt(),items:[{itemId:'999',quantity:3,netLineMinor:10001}]}},102)!;
  r.instance.update(another);assert.deepEqual(r.google.map(g=>[g.transaction_id,g.items[0].item_id]),[['A101','502'],['A102','999']]);
});

test('Google identity is ephemeral, order-bound, and fetched only under marketing consent',async()=>{
  const r=rig();const received:unknown[]=[];const requested:unknown[]=[];
  let resolve:(data:{em:string}|null)=>void=()=>{};
  r.ports.google=(data,identity)=>received.push({data,identity});
  r.ports.googleIdentity=order=>{requested.push([order.id,order.number]);return new Promise(done=>resolve=done);};
  r.setConsent(both);r.instance.update(bound());r.instance.refresh();
  assert.deepEqual(requested,[[101,'A101']]);assert.deepEqual(received,[]);
  resolve({em:'a'.repeat(64)});await new Promise(setImmediate);
  assert.equal(received.length,1);
  assert.deepEqual((received[0] as {identity:unknown}).identity,{em:'a'.repeat(64)});
  assert.equal(JSON.stringify([...r.storage.values.values()]).includes('a'.repeat(64)),false);
  r.instance.refresh();assert.equal(received.length,1);
});
test('analytics-only never requests or receives matching identity',()=>{
  const r=rig();let requested=0;const received:unknown[]=[];
  r.ports.googleIdentity=async()=>{requested++;return {em:'a'.repeat(64)}};
  r.ports.google=(data,identity)=>received.push(identity);
  r.setConsent(analytics);r.instance.update(bound());
  assert.equal(requested,0);assert.deepEqual(received,[undefined]);
});
test('withdrawal before identity resolves sends no hashes, regrant does not replay GA4',async()=>{
  const r=rig();const received:unknown[]=[];
  let resolve:(data:{em:string}|null)=>void=()=>{};
  r.ports.googleIdentity=()=>new Promise(done=>resolve=done);
  r.ports.google=(data,identity)=>received.push(identity);
  r.setConsent(both);r.instance.update(bound());r.setConsent(analytics);r.instance.refresh();
  assert.deepEqual(received,[undefined]);r.setConsent(both);r.instance.refresh();
  resolve({em:'a'.repeat(64)});await new Promise(setImmediate);
  assert.deepEqual(received,[undefined]);
});
test('old order identity discarded when order changes during request',async()=>{
  const r=rig();const received:unknown[]=[];const promises:((data:{em:string}|null)=>void)[]=[];
  r.ports.googleIdentity=()=>new Promise(done=>promises.push(done));
  r.ports.google=(data,identity)=>received.push({transaction:data.transaction_id,identity});
  r.setConsent(both);r.instance.update(bound());
  r.instance.update({...bound(),id:202,number:'A202'});
  promises[0]({em:'a'.repeat(64)});await new Promise(setImmediate);assert.deepEqual(received,[]);
  promises[1]({em:'b'.repeat(64)});await new Promise(setImmediate);
  assert.deepEqual(received,[{transaction:'A202',identity:{em:'b'.repeat(64)}}]);
});
test('total consent withdrawal and unmount prevent pending identity from dispatching',async()=>{
  for(const stop of ['withdraw','dispose']){
    const r=rig();let resolve:(data:{em:string}|null)=>void=()=>{};
    r.ports.googleIdentity=()=>new Promise(done=>resolve=done);
    r.setConsent(both);r.instance.update(bound());
    if(stop==='withdraw'){r.setConsent(denied);r.instance.refresh();}else r.instance.dispose();
    resolve({em:'c'.repeat(64)});await new Promise(setImmediate);assert.equal(r.google.length,0);
  }
});
test('invalidated authoritative receipt while identity awaits remains eligible for later receipt',async()=>{
  const r=rig();let resolve:(data:{em:string}|null)=>void=()=>{};
  r.ports.googleIdentity=()=>new Promise(done=>resolve=done);
  r.setConsent(both);r.instance.update(bound());r.instance.update({...bound(),analyticsReceipt:undefined});
  resolve({em:'d'.repeat(64)});await new Promise(setImmediate);assert.equal(r.google.length,0);
  r.setConsent(analytics);r.instance.update(bound());assert.equal(r.google.length,1);
});
