const assert=require('node:assert/strict'),test=require('node:test'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript'),crypto=require('node:crypto');
const id=101,number='SYNTHETIC101',cookie='101.wc_order_SYNTHETIC',secret='synthetic-service-only';
function fixture({key=secret,mutate=x=>x,fails=false,base='https://wordpress.invalid',redirect=false}={}) {
  const calls=[],modules=new Map(),redirected=[];
  const sandbox=vm.createContext({URL,Headers,AbortSignal,Date,process:{env:{BABYKANGAROO_PREVIEW_SECRET:key}},fetch:async(url,options)=>{
    const payload=JSON.parse(options.body);calls.push({url,options,payload});
    const expected=crypto.createHmac('sha256',secret).update('analytics-identity.v1.'+options.headers.get('X-BabyKangaroo-Time')+'.'+options.body).digest('hex');
    assert.equal(options.headers.get('X-BabyKangaroo-Signature'),expected);
    assert.equal(options.cache,'no-store');assert.equal(options.method,'POST');assert.equal(options.redirect,'error');
    if (redirect) {
      if(options.redirect!=='error')redirected.push({destination:'https://wrong.invalid/',body:options.body,headers:options.headers});
      throw Error('redirect rejected by fetch');
    }
    if(fails)throw Error('offline');
    return {ok:true,json:async()=>mutate({id:payload.id,eventId:payload.eventId,lane:payload.lane,hashes:{em:'a'.repeat(64)}})};
  }});
  function load(name) {
    if(name==='server-only')return {};
    if(name==='node:crypto')return crypto;
    if(name==='./wordpress')return {wordpressHeaders:h=>new Headers(h),wordpressRestUrl:p=>new URL(p,base)};
    name=name.replace(/^\.\//,'').replace(/\.ts$/,'');
    if(modules.has(name))return modules.get(name);
    const file=path.join(__dirname,'..','lib',name+'.ts'),exports={};modules.set(name,exports);
    const source=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
    vm.runInContext('(function(exports,require){'+source+'\n})',sandbox,{filename:file})(exports,load);return exports;
  }
  return {...load('analytics-identity-server'),calls,redirected};
}
const copy=x=>JSON.parse(JSON.stringify(x));
test('service uses signed exact order-bound request and random nonce, no hashes/raw contact in request',async()=>{
  const f=fixture();
  for(const lane of ['google','meta']) assert.deepEqual(copy(await f.orderIdentity(cookie,{id,number},lane,true)),{em:'a'.repeat(64)});
  assert.equal(f.calls.length,2);
  for(const [i,lane] of ['google','meta'].entries()){
    const {payload,url}=f.calls[i];
    assert.equal(url.toString(),'https://wordpress.invalid/babykangaroo/v1/payments/analytics-identity');
    assert.deepEqual({...payload,nonce:undefined},{id,key:'wc_order_SYNTHETIC',eventId:'purchase-'+number,lane,marketing:true,nonce:undefined});
    assert.match(payload.nonce,/^[a-f0-9]{32}$/);
  }
  assert.notEqual(f.calls[0].payload.nonce,f.calls[1].payload.nonce);
});
test('wrong cookie/order, missing secret or disabled marketing does not request identity',async()=>{
  for(const [key,ref,order,consent] of [[secret,cookie,{id:999,number},true],[secret,'bad',{id,number},true],['',cookie,{id,number},true],[secret,cookie,{id,number},false]]){
    const f=fixture({key});assert.equal(await f.orderIdentity(ref,order,'google',consent),null);assert.equal(f.calls.length,0);
  }
});
test('unexpected lane, wrong identity/event, extra fields or malformed hashes fail closed',async()=>{
  for(const mutate of [x=>({...x,id:999}),x=>({...x,eventId:'wrong'}),x=>({...x,lane:'meta'}),x=>({...x,hashes:{em:'not-hash'}}),x=>({...x,hashes:{em:'a'.repeat(64),fn:'b'.repeat(64)}})]){
    const f=fixture({mutate});assert.equal(await f.orderIdentity(cookie,{id,number},'google',true),null);
  }
  const f=fixture({fails:true});assert.equal(await f.orderIdentity(cookie,{id,number},'google',true),null);
});

test('redirect is fail-closed and never forwards key, signature or contact identity',async()=>{
  const f=fixture({redirect:true});
  assert.equal(await f.orderIdentity(cookie,{id,number},'google',true),null);
  assert.equal(f.calls.length,1);assert.equal(f.calls[0].options.redirect,'error');
  assert.equal(f.redirected.length,0);
});
test('non-TLS remote, credential-bearing and non-HTTP URLs never receive signed identity request; literal loopback allowed',async()=>{
  for(const base of ['http://wordpress.invalid','http://localhost','http://192.168.0.1','https://user:pass@wordpress.invalid','ftp://wordpress.invalid']){
    const f=fixture({base});assert.equal(await f.orderIdentity(cookie,{id,number},'meta',true),null);assert.equal(f.calls.length,0);
  }
  for(const base of ['http://127.0.0.1:18765','http://[::1]:18765','https://wordpress.invalid']){
    const f=fixture({base});assert.deepEqual(copy(await f.orderIdentity(cookie,{id,number},'meta',true)),{em:'a'.repeat(64)});assert.equal(f.calls.length,1);
  }
});
