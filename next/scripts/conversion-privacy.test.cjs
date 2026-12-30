const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

// Load the actual route and actual consent, same-origin and IP helpers. The order read and
// provider dispatch are explicit in-process fixtures; real network/provider code never runs.
const root = path.resolve(__dirname, '..');
const scoped = 'https://fixture.invalid';
const orderRef = '101.wc_order_SYNTHETIC';
const eligible = { id: 101, number: 'SYNTHETIC101', outcome: 'paid', test: false, currency: 'UAH', total: 12345 };
const payload = { eventId: 'purchase-SYNTHETIC101', user: Object.fromEntries(['em','ph','fn','ln','country'].map((k,i)=>[k,String(i+1).repeat(64)])),
  fbp:'fb.1.123456.456', fbc:'fb.1.123456.fixture-click', url:scoped+'/checkout/result', value:0.01, currency:'USD' };
const optIn = marketing => encodeURIComponent(JSON.stringify({ necessary:true,functional:false,analytics:true,marketing,version:1,updatedAt:'2026-12-30T00:00:00Z' }));
function fixture({ order=eligible, providerFails=false, providerThrows=false, pixel='synthetic-pixel', savedIdentity=null }={}) {
  const scheduled=[], fetches=[], reads=[], errors=[], identityReads=[];
  const sandbox=vm.createContext({ URL, Headers, AbortSignal, Date, process:{env:{META_PIXEL_ID:pixel,META_CAPI_ACCESS_TOKEN:'synthetic-token'}},
    console:{error:(...args)=>errors.push(args)}, fetch:async(url,opts)=>{
      fetches.push({ url, body:JSON.parse(opts.body) }); if(providerThrows)throw Error('fake transport failure');
      return {ok:!providerFails,status:providerFails?503:200};
    } });
  const modules=new Map();
  const stub={
    'next/server':{ NextResponse: Response, after:callback=>scheduled.push(callback) },
    '@/lib/checkout-server':{ ORDER_COOKIE:'bk_order', orderAction:async(ref,action)=>{
      reads.push([ref,action]);return ref===orderRef?order:null;
    }},
    '@/lib/analytics-identity-server':{ orderIdentity:async(...args)=>{identityReads.push(args);return savedIdentity;} },
    'node:dns':{ promises: { reverse:()=>{throw Error('DNS forbidden')},lookup:()=>{throw Error('DNS forbidden')} }},
    'node:net':{ isIP:require('node:net').isIP }
  };
  function load(name) {
    if(Object.hasOwn(stub,name))return stub[name];
    if(modules.has(name))return modules.get(name);
    const file=path.join(root,name.replace(/^@\//,'')+'.ts');
    const exports={};modules.set(name,exports);
    const source=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
    vm.runInContext('(function(exports,require){'+source+'\n})',sandbox,{filename:file})(exports,load);return exports;
  }
  const {POST}=load('app/api/conversion/route');
  const google=load('app/api/conversion/identity/route').POST;
  async function request({data=payload,text, consent=optIn(true), ref=orderRef, origin=scoped, site='same-origin',lane='meta'}={}) {
    return (lane==='google'?google:POST)({ headers:new Headers({origin,host:'fixture.invalid','sec-fetch-site':site,'user-agent':'Fixture-UA','x-forwarded-for':'192.0.2.45'}),
      nextUrl:new URL(scoped+'/api/conversion'), text:async()=>text??JSON.stringify(data),
      cookies:{get:key=>key==='bk_consent'?{value:consent}:key==='bk_order'&&ref?{value:ref}:undefined} });
  }
  async function drain(){for(const callback of scheduled.splice(0))await callback();}
  return {request,drain,reads,scheduled,fetches,errors,identityReads};
}
test('malicious syntactically valid contact hashes are ignored; authenticated gross and permitted context remain',async()=>{
  const f=fixture();const r=await f.request();
  assert.equal(r.status,202);assert.equal(r.headers.get('Cache-Control'),'no-store');
  assert.deepEqual(f.reads,[[orderRef,'view']]);assert.equal(f.fetches.length,0);assert.equal(f.scheduled.length,1);
  await f.drain();assert.equal(f.fetches.length,1);
  const event=f.fetches[0].body.data[0];
  assert.deepEqual(event.user_data,{client_user_agent:'Fixture-UA',client_ip_address:'192.0.2.45',fbp:payload.fbp,fbc:payload.fbc});
  assert.deepEqual(event.custom_data,{currency:'UAH',value:123.45,order_id:'SYNTHETIC101'});
  assert.equal(event.event_id,payload.eventId);assert.equal(event.event_source_url,payload.url);
  assert.equal(f.errors.length,0);assert(!JSON.stringify(event).includes('1'.repeat(64)));
});
test('no contact hashes with missing, null, malformed or untrusted user shapes',async()=>{
  for(const user of [undefined,null,[],0,'a'.repeat(64),{'em':'a'.repeat(64),'external_id':'b'.repeat(64)}]){
    const f=fixture();assert.equal((await f.request({data:{...payload,user}})).status,202);
    await f.drain();assert.deepEqual(Object.keys(f.fetches[0].body.data[0].user_data).sort(),['client_ip_address','client_user_agent','fbc','fbp']);
  }
});
test('cross-origin and cross-site return 403, no order or provider',async()=>{
  for(const request of [{origin:'https://other.invalid'},{site:'cross-site'}]){
    const f=fixture();assert.equal((await f.request(request)).status,403);assert.deepEqual([f.reads.length,f.scheduled.length,f.fetches.length],[0,0,0]);
  }
});
test('no consent, malformed consent and no pixel each short circuit 204',async()=>{
  for(const opts of [{consent:optIn(false)},{consent:'garbage'},{consent:''}]){
    const f=fixture();assert.equal((await f.request(opts)).status,204);assert.deepEqual([f.reads.length,f.scheduled.length],[0,0]);
  }
  const f=fixture({pixel:''});assert.equal((await f.request()).status,204);assert.equal(f.reads.length,0);
});
test('forbidden order reference, test order, pending order and event ID mismatch are not sent',async()=>{
  const cases=[[{}, {ref:'202.wc_order_FOREIGN'}],[{}, {ref:''}],[{order:{...eligible,test:true}},{}],
    [{order:{...eligible,outcome:'pending'}},{}],[{}, {data:{...payload,eventId:'purchase-OTHER'}}]];
  for(const [options,req] of cases){const f=fixture(options);assert.equal((await f.request(req)).status,204);assert.equal(f.scheduled.length,0);}
});
test('malformed, non-object and oversized request fail before order or dispatch',async()=>{
  for(const [body,status] of [['{',400],['null',400],['[]',400],['"string"',400],['x'.repeat(4001),413]]){
    const f=fixture();assert.equal((await f.request({text:body})).status,status);assert.deepEqual([f.reads.length,f.scheduled.length],[0,0]);
  }
});
test('provider failure remains an attempted 202; failure logged, no fake acknowledgement',async()=>{
  for(const options of [{providerFails:true},{providerThrows:true}]){
    const f=fixture(options);assert.equal((await f.request()).status,202);await f.drain();
    assert.equal(f.fetches.length,1);assert.equal(f.errors.length,1);
    assert.equal(f.fetches[0].body.data[0].custom_data.value,123.45);
    assert(!Object.hasOwn(f.fetches[0].body.data[0].user_data,'em'));
  }
});

test('Meta accepts only saved-order service identity, never client identity; unchanged gross',async()=>{
  const saved={em:'a'.repeat(64),ph:'b'.repeat(64),fn:'c'.repeat(64),ln:'d'.repeat(64),country:'e'.repeat(64)};
  const f=fixture({savedIdentity:saved});assert.equal((await f.request()).status,202);await f.drain();
  const event=f.fetches[0].body.data[0];
  assert.deepEqual(f.identityReads,[[orderRef,eligible,'meta',true]]);
  for(const [k,v] of Object.entries(saved))assert.deepEqual(event.user_data[k],[v]);
  assert.equal(event.custom_data.value,123.45);assert(!JSON.stringify(event).includes('1'.repeat(64)));
});
test('Google request is marketing-only, exact authenticated order and event, private ephemeral response',async()=>{
  const saved={em:'a'.repeat(64),ph:'b'.repeat(64)};
  const f=fixture({savedIdentity:saved});
  const valid={id:101,eventId:payload.eventId};
  const r=await f.request({lane:'google',data:valid});
  assert.equal(r.status,200);assert.equal(r.headers.get('Cache-Control'),'private, no-store');
  assert.deepEqual(await r.json(),{id:101,eventId:payload.eventId,lane:'google',hashes:saved});
  assert.deepEqual(f.identityReads,[[orderRef,eligible,'google',true]]);
  assert.equal(f.fetches.length+f.scheduled.length,0);
  for(const req of [{consent:optIn(false)},{consent:''},{consent:'bad'},{ref:'999.wc_order_WRONG'}, {data:{id:999,eventId:payload.eventId}}, {data:{id:101,eventId:'purchase-WRONG'}}]){
    const x=fixture({savedIdentity:saved});assert.equal((await x.request({lane:'google',data:valid,...req})).status,204);
    assert.equal(x.identityReads.length,0);
  }
  const x=fixture({savedIdentity:saved});assert.equal((await x.request({lane:'google',data:valid,site:'cross-site'})).status,403);
  assert.equal(x.identityReads.length,0);
});
