const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const load=()=>import('../worker/index.js');
const id='11111111-1111-4111-8111-111111111111',id2='22222222-2222-4222-8222-222222222222',now=1800000000000;
const env={TWENTY_API_KEY:'synthetic-key',CF_ACCESS_CLIENT_ID:'synthetic-client',CF_ACCESS_CLIENT_SECRET:'synthetic-secret',ASSETS:{fetch:async()=>new Response('asset')}};
const input=(extra={})=>({submissionId:id,name:'Pessoa Exemplo',email:'synthetic@example.org',phone:'(21) 99999-9900',website:'',startedAt:now-3000,origin:'hero',page:'/',attribution:{utm_source:'teste',fbclid:'sintetico'},simulation:{leads:600,neglect:15,conversion:10,ticket:1000,used:true,monthly:999999999},...extra});
function req(body=input(),options={}){return new Request('https://nexusfluxo.com/api/lead',{method:'POST',headers:{origin:'https://nexusfluxo.com','content-type':'application/json','cf-connecting-ip':'192.0.2.1',...options.headers},body:JSON.stringify(body),...options});}
// Simulated REST store shared by independent Worker isolates, with ambiguous writes and conflicts.
function mocked({before=()=>null,after=()=>null,seed=[]}={}){
 const calls=[],rows=new Map(seed.map(row=>['people/'+row.id,row]));
 const fetchImpl=async(url,options)=>{
  const u=new URL(url),[object,key]=u.pathname.slice('/rest/'.length).split('/');
  const body=options.body?JSON.parse(options.body):null,call={url,options,object,key,body};calls.push(call);
  const intercepted=await before(call);if(intercepted)return intercepted;
  if(options.method==='GET'){
   if(!key)return Response.json({data:{people:[...rows].filter(([k])=>k.startsWith('people/')).map(([,v])=>v)},pageInfo:{hasNextPage:false}});
   const row=rows.get(object+'/'+key);return row?Response.json({data:{[{people:'person',notes:'note',noteTargets:'noteTarget'}[object]]:row}}):new Response(null,{status:404});
  }
  assert.equal(options.method,'POST');const path=object+'/'+body.id;
  if(rows.has(path))return Response.json({error:'duplicate'},{status:409});rows.set(path,structuredClone(body));
  await after(call);
  return Response.json({data:{['create'+{people:'Person',notes:'Note',noteTargets:'NoteTarget'}[object]]:{id:body.id}}});
 };
 return {calls,rows,fetchImpl,writes:()=>calls.filter(c=>c.options.method==='POST')};
}
const handler=(createHandler,mock,extra={})=>createHandler({fetchImpl:mock.fetchImpl,now:()=>now,log:()=>{},...extra});
function expected(salt,...parts){const a=createHash('sha256').update(JSON.stringify([salt,...parts])).digest('hex').slice(0,32).split('');a[12]='4';a[16]='8';const s=a.join('');return `${s.slice(0,8)}-${s.slice(8,12)}-${s.slice(12,16)}-${s.slice(16,20)}-${s.slice(20)}`;}

test('Worker: deterministic IDs converge with SDR phone salt; GET before POST; new consents unknown',async()=>{
 const {createHandler}=await load(),mock=mocked(),handle=handler(createHandler,mock);const r=await handle(req(),env);
 assert.equal(r.status,201);assert.deepEqual(await r.json(),{ok:true,submissionId:id});assert.equal(mock.writes().length,3);
 assert.equal(mock.writes()[0].object,'notes');
 const person=mock.writes().find(c=>c.object==='people').body,note=mock.writes().find(c=>c.object==='notes').body,target=mock.writes().find(c=>c.object==='noteTargets').body;
 assert.equal(person.id,expected('nexus-sdr-h1','person','+5521999999900'));
 assert.equal(note.id,expected('nexus-lp-v11','note',id));assert.equal(target.id,expected('nexus-lp-v11','target',id));
 assert.equal(person.consentimentoEmail,'DESCONHECIDO');assert.equal(person.consentimentoWhatsapp,'DESCONHECIDO');
 assert.deepEqual(person.name,{firstName:'Pessoa',lastName:'Exemplo'});assert.equal(person.phones.primaryPhoneCountryCode,'BR');assert.equal(person.phones.primaryPhoneNumber,'21999999900');
 assert.match(note.bodyV2.markdown,/mensal: R\$ 9\.000; anual: R\$ 108\.000/);assert.doesNotMatch(note.bodyV2.markdown,/999999999/);assert.match(note.bodyV2.markdown,/utm_source: `teste`/);
 assert.equal(target.noteId,note.id);assert.equal(target.targetPersonId,person.id);
 for(const write of mock.writes())assert.ok(mock.calls.slice(0,mock.calls.indexOf(write)).some(c=>c.options.method==='GET'&&c.url.includes('/'+write.body.id+'?')));
 for(const call of mock.calls){assert.equal(call.options.redirect,'manual');assert.equal(new URL(call.url).origin,'https://twenty.nexusfluxo.com');assert.equal(call.options.headers['CF-Access-Client-Secret'],'synthetic-secret');assert.equal(call.options.headers.authorization,'Bearer synthetic-key');}
 assert.equal(r.headers.get('cache-control'),'no-store');
});

test('Worker: replay across fresh isolates, simultaneous creation and lost response never duplicate rows',async()=>{
 const {createHandler}=await load();let lost=true;const mock=mocked({after:call=>{if(call.object==='notes'&&lost){lost=false;throw Error('private lost response');}}});
 const outcomes=await Promise.all([handler(createHandler,mock)(req(),env),handler(createHandler,mock)(req(),env)]);assert.ok(outcomes.every(r=>r.ok));
 assert.equal(mock.rows.size,3);assert.equal((await handler(createHandler,mock)(req(),env)).status,201);assert.equal(mock.rows.size,3);
 const writes=mock.writes().length;await handler(createHandler,mock)(req(),env);assert.equal(mock.writes().length,writes);
});

test('Worker: second submission and legacy BR phone converge without changing existing opt-out/name/email',async()=>{
 const {createHandler}=await load(),legacy={id:id2,name:{firstName:'Original'},emails:{primaryEmail:'original@example.org'},phones:{primaryPhoneNumber:'+55 (21) 9999-9900',primaryPhoneCallingCode:'+55',primaryPhoneCountryCode:'BR'},consentimentoEmail:'OPT_OUT',consentimentoWhatsapp:'OPT_OUT'};
 const mock=mocked({seed:[legacy]});assert.equal((await handler(createHandler,mock)(req(),env)).status,201);
 assert.equal((await handler(createHandler,mock)(req(input({submissionId:'33333333-3333-4333-8333-333333333333',email:'corrected@example.org'})),env)).status,201);
 assert.deepEqual(mock.rows.get('people/'+id2),legacy);assert.equal(mock.writes().filter(c=>c.object==='people').length,0);assert.equal(mock.rows.size,5);
 assert.ok(mock.writes().filter(c=>c.object==='noteTargets').every(c=>c.body.targetPersonId===id2));
 assert.ok(mock.writes().filter(c=>c.object==='notes').some(c=>c.body.bodyV2.markdown.includes('corrected@example.org')));
});

test('Worker: partial target failure resumes in another isolate; same-job content change conflicts',async()=>{
 const {createHandler}=await load();let fail=true;const mock=mocked({before:c=>c.object==='noteTargets'&&c.options.method==='POST'&&fail?new Response('private',{status:503}):null});
 const handle=handler(createHandler,mock);const bad=await handle(req(),env);assert.equal(bad.status,502);assert.doesNotMatch(await bad.text(),/private|synthetic|Twenty/);
 assert.equal((await handle(req(input({email:'other@example.org'})),env)).status,409);fail=false;
 assert.equal((await handler(createHandler,mock)(req(),env)).status,201);assert.equal(mock.rows.size,3);
 assert.equal(mock.writes().filter(c=>c.object==='people').length,1);assert.equal(mock.writes().filter(c=>c.object==='notes').length,1);
});

test('A1: independent isolates reject changed email/phone after success without touching original rows',async t=>{
 const {createHandler}=await load();
 for(const changed of [{email:'other@example.org'},{phone:'(21) 98888-8800'}])await t.test(Object.keys(changed)[0],async()=>{
  const mock=mocked(),first=handler(createHandler,mock),second=handler(createHandler,mock);
  assert.equal((await first(req(),env)).status,201);
  const saved=structuredClone([...mock.rows]),writes=mock.writes().length;
  const conflict=await second(req(input(changed)),env);assert.equal(conflict.status,409);assert.equal((await conflict.json()).ok,false);
  assert.deepEqual([...mock.rows],saved);assert.equal(mock.writes().length,writes);
  // A rejected candidate must not poison this isolate's cache for the actual owner.
  assert.equal((await second(req(),env)).status,201);assert.deepEqual([...mock.rows],saved);
 });
});

test('A1: durable reservation rejects changed payload after partial person or target failure',async t=>{
 const {createHandler}=await load();
 for(const object of ['people','noteTargets'])for(const changed of [{email:'other@example.org'},{phone:'(21) 98888-8800'}])await t.test(object+' / '+Object.keys(changed)[0],async()=>{
  let failing=true;const mock=mocked({before:c=>c.object===object&&c.options.method==='POST'&&failing?new Response(null,{status:503}):null});
  const first=handler(createHandler,mock),second=handler(createHandler,mock);
  assert.equal((await first(req(),env)).status,502);
  const saved=structuredClone([...mock.rows]),writes=mock.writes().length;
  assert.ok(mock.rows.has('notes/'+expected('nexus-lp-v11','note',id)));
  const conflict=await second(req(input(changed)),env);assert.equal(conflict.status,409);assert.equal((await conflict.json()).ok,false);
  assert.deepEqual([...mock.rows],saved);assert.equal(mock.writes().length,writes);
  failing=false;assert.equal((await second(req(),env)).status,201);
  assert.equal(mock.rows.size,3);
  const note=mock.rows.get('notes/'+expected('nexus-lp-v11','note',id));assert.deepEqual(note,saved.find(([key])=>key.startsWith('notes/'))[1]);
  const target=mock.rows.get('noteTargets/'+expected('nexus-lp-v11','target',id));assert.equal(target.noteId,note.id);assert.equal(target.targetPersonId,expected('nexus-sdr-h1','person','+5521999999900'));
 });
});

test('A1: concurrent divergent payloads reserve one immutable note across independent isolates',async t=>{
 const {createHandler,validateLead,fingerprintLead}=await load();
 for(const changed of [{email:'other@example.org'},{phone:'(21) 98888-8800'}])await t.test(Object.keys(changed)[0],async()=>{
  let arrived=0,release;const both=new Promise(resolve=>release=resolve);
  const mock=mocked({before:async c=>{
   // Both initial reads miss: only atomic uniqueness of the note POST can pick the owner.
   if(c.object==='notes'&&c.key&&c.options.method==='GET'&&arrived<2){if(++arrived===2)release();await both;return new Response(null,{status:404});}
  }});
  const handles=[handler(createHandler,mock),handler(createHandler,mock)],payloads=[input(),input(changed)];
  const responses=await Promise.all(handles.map((h,i)=>h(req(payloads[i]),env)));
  assert.deepEqual(responses.map(r=>r.status).sort((a,b)=>a-b),[201,409]);
  const winner=responses.findIndex(r=>r.status===201),loser=1-winner,lead=validateLead(payloads[winner],now);
  assert.equal((await responses[loser].json()).ok,false);assert.equal(mock.rows.size,3);
  assert.equal(mock.writes().filter(c=>c.object==='people').length,1);
  const note=mock.rows.get('notes/'+expected('nexus-lp-v11','note',id)),target=mock.rows.get('noteTargets/'+expected('nexus-lp-v11','target',id));
  assert.ok(note.bodyV2.markdown.endsWith('Fingerprint SHA-256 (v1): '+await fingerprintLead(lead)));
  assert.ok(note.bodyV2.markdown.includes(lead.email));assert.ok(note.bodyV2.markdown.includes(lead.e164));
  assert.equal(target.noteId,note.id);assert.equal(target.targetPersonId,expected('nexus-sdr-h1','person',lead.e164));
  assert.equal(mock.rows.get('people/'+target.targetPersonId).emails.primaryEmail,lead.email);
  const saved=structuredClone([...mock.rows]),writes=mock.writes().length;
  assert.equal((await handles[loser](req(payloads[winner]),env)).status,201);
  assert.deepEqual([...mock.rows],saved);assert.equal(mock.writes().length,writes);
 });
});

test('A1: target reconciliation validates noteId and targetPersonId on GET and POST conflict',async t=>{
 const {createHandler}=await load();
 for(const field of ['noteId','targetPersonId'])for(const conflictOnPost of [false,true])await t.test(field+' / '+(conflictOnPost?'POST conflict':'GET'),async()=>{
  let hide=false;const mock=mocked({before:c=>{if(hide&&c.object==='noteTargets'&&c.key&&c.options.method==='GET'){hide=false;return new Response(null,{status:404});}}});
  assert.equal((await handler(createHandler,mock)(req(),env)).status,201);
  const key='noteTargets/'+expected('nexus-lp-v11','target',id);mock.rows.get(key)[field]=id2;
  const saved=structuredClone([...mock.rows]);hide=conflictOnPost;
  const response=await handler(createHandler,mock)(req(),env);assert.equal(response.status,409);assert.equal((await response.json()).ok,false);
  assert.deepEqual([...mock.rows],saved);
 });
});

test('A1: notes without durable fingerprint or with altered contents fail closed before person lookup',async t=>{
 const {createHandler}=await load();
 for(const mode of ['legacy','changed fingerprint','changed text'])await t.test(mode,async()=>{
  const mock=mocked();assert.equal((await handler(createHandler,mock)(req(),env)).status,201);
  const note=mock.rows.get('notes/'+expected('nexus-lp-v11','note',id));
  if(mode==='legacy')note.bodyV2.markdown=note.bodyV2.markdown.replace(/\n\nFingerprint SHA-256 \(v1\): [a-f0-9]{64}$/,'');
  else if(mode==='changed fingerprint')note.bodyV2.markdown=note.bodyV2.markdown.replace(/[a-f0-9]{64}$/, '0'.repeat(64));
  else note.bodyV2.markdown='Different contents\n\n'+note.bodyV2.markdown;
  const saved=structuredClone([...mock.rows]),start=mock.calls.length;
  assert.equal((await handler(createHandler,mock)(req(),env)).status,409);assert.deepEqual([...mock.rows],saved);
  assert.ok(mock.calls.slice(start).every(c=>c.object==='notes'&&c.options.method==='GET'));
 });
});

test('A1: normalized replay survives cache expiration without binding token or timestamp',async()=>{
 const {createHandler}=await load(),mock=mocked();let time=now;
 const first=handler(createHandler,mock,{now:()=>time});assert.equal((await first(req(),env)).status,201);
 const saved=structuredClone([...mock.rows]);time+=600001;
 const replay=input({name:' Pessoa Exemplo ',email:' SYNTHETIC@EXAMPLE.ORG ',phone:'+55 (21) 99999-9900',startedAt:time-3000,turnstileToken:'another-token',attribution:{fbclid:'sintetico',utm_source:'teste'}});
 assert.equal((await first(req(replay),env)).status,201);assert.deepEqual([...mock.rows],saved);
 const fresh=handler(createHandler,mock,{now:()=>time});assert.equal((await fresh(req({...replay,email:'other@example.org'}),env)).status,409);assert.deepEqual([...mock.rows],saved);
});

test('Worker: incomplete phone lookup fails safely, no blind duplicate creation',async()=>{
 const {createHandler}=await load();const mock=mocked({before:c=>c.object==='people'&&!c.key?Response.json({data:{people:[]},pageInfo:{hasNextPage:true,endCursor:'same'}}):null});
 assert.equal((await handler(createHandler,mock)(req(),env)).status,502);assert.deepEqual(mock.writes().map(c=>c.object),['notes']);assert.equal(mock.rows.size,1);
});

test('Worker: unused simulation omitted, precise numbers formatted pt-BR, attribution cannot auto-link',async()=>{
 const {validateLead,noteBody}=await load();const unused=validateLead(input({simulation:{used:false,leads:600}}),now);assert.equal(unused.simulation,null);assert.match(noteBody(unused,'https://nexusfluxo.com'),/Não utilizou o simulador/);assert.doesNotMatch(noteBody(unused,'https://nexusfluxo.com'),/600|9\.000/);
 const body=noteBody(validateLead(input({attribution:{utm_source:'https://example.org/`<x>'},simulation:{leads:777,neglect:13.37,conversion:4.2,ticket:1234.56,used:true}}),now),'https://nexusfluxo.com');
 assert.match(body,/vendas potenciais: 4,36;.*5\.386,59; anual: R\$ 64\.639,08/);assert.match(body,/utm_source: `https:\/\/example.org\/&#96;&lt;x&gt;`/);assert.doesNotMatch(body,/0000001|64639\.079/);
});

test('Worker: sanitized failure logs contain only fixed step/status, never contact/body/secrets',async()=>{
 const {createHandler}=await load();for(const mode of ['http','transport']){const logs=[];const mock=mocked({before:()=>{if(mode==='transport')throw Error('synthetic@example.org synthetic-secret private');return new Response('synthetic@example.org private',{status:401});}});
 assert.equal((await handler(createHandler,mock,{log:v=>logs.push(v)})(req(),env)).status,502);assert.ok(logs.some(l=>l.status===(mode==='http'?401:0)));
 for(const entry of logs){assert.deepEqual(Object.keys(entry),['step','status']);assert.match(entry.step,/^[a-z_]+$/);assert.equal(typeof entry.status,'number');}assert.doesNotMatch(JSON.stringify(logs),/synthetic|private|@|https|111111/);}
});

test('Worker: invalid values, honeypot, timing, foreign phone and oversized JSON never call Twenty',async()=>{
 const {createHandler,validateLead}=await load();let calls=0;const cases=[{name:''},{name:'x'.repeat(121)},{email:'bad'},{phone:'+12025550123'},{website:'spam'},{startedAt:now-100},{startedAt:now-86400001},{attribution:{utm_source:'x'.repeat(201)}},{simulation:{leads:100001,neglect:15,conversion:10,ticket:1000,used:true}},{simulation:{leads:600,neglect:101,conversion:10,ticket:1000,used:true}},{submissionId:'bad'}];
 assert.doesNotThrow(()=>validateLead(input({startedAt:now-7200001}),now));
 for(const extra of cases){const h=createHandler({now:()=>now,log:()=>{},fetchImpl:async()=>{calls++;throw Error();}});assert.equal((await h(req(input(extra)),env)).status,400,JSON.stringify(extra));}
 const h=createHandler({now:()=>now,log:()=>{},fetchImpl:async()=>{calls++;}});assert.equal((await h(req(input({extra:'x'.repeat(9000)})),env)).status,413);assert.equal(calls,0);
});

test('Worker: same-origin JSON POST only; secrets fail closed; fixed host ignores redundant URL env',async()=>{
 const {createHandler}=await load(),mock=mocked(),h=handler(createHandler,mock);
 assert.equal((await h(req(input(),{headers:{origin:'https://other.example','content-type':'application/json'}}),env)).status,403);
 assert.equal((await h(new Request('https://nexusfluxo.com/api/lead'),env)).status,405);
 assert.equal((await h(req(input(),{headers:{origin:'https://nexusfluxo.com','content-type':'text/plain'}}),env)).status,415);
 assert.equal((await h(req(),{...env,TWENTY_API_KEY:''})).status,503);assert.equal(mock.calls.length,0);
 assert.equal((await h(req(),{...env,TWENTY_URL:'https://untrusted.example'})).status,201);assert.ok(mock.calls.every(c=>c.url.startsWith('https://twenty.nexusfluxo.com/')));
});

test('Worker: bounded best-effort IP rate limit responds 429 and expires',async()=>{
 const {createHandler}=await load();let t=now;const h=createHandler({now:()=>t,log:()=>{},fetchImpl:async()=>{throw Error();}});
 for(let i=0;i<8;i++)assert.equal((await h(req(input({website:'bot'})),env)).status,400);
 const limit=await h(req(),env);assert.equal(limit.status,429);assert.equal(limit.headers.get('retry-after'),'60');t+=61000;assert.equal((await h(req(input({website:'bot'})),env)).status,400);
});

test('Worker: Turnstile gated by env; server refuses missing/foreign token even if config fetch failed',async()=>{
 const {createHandler}=await load(),mock=mocked();let checks=0;const h=handler(createHandler,mock,{fetchImpl:async(url,o)=>{if(url.includes('siteverify')){checks++;return Response.json({success:true,hostname:'nexusfluxo.com'});}return mock.fetchImpl(url,o);}});
 const enabled={...env,TURNSTILE_SECRET:'private-turnstile',TURNSTILE_SITE_KEY:'public-site-key'};
 assert.equal((await h(req(),enabled)).status,400);assert.equal(mock.calls.length,0);
 assert.equal((await h(req(input({turnstileToken:'token'})),enabled)).status,201);assert.equal(checks,1);assert.equal((await h(req(),enabled)).status,200);assert.equal(checks,1);
 assert.deepEqual(await (await h(new Request('https://nexusfluxo.com/api/lead-config'),enabled)).json(),{turnstileEnabled:true,siteKey:'public-site-key'});
 const bad=handler(createHandler,mock,{fetchImpl:async()=>Response.json({success:true,hostname:'other.example'})});assert.equal((await bad(req(input({turnstileToken:'token'})),enabled)).status,400);
});

test('Worker/assets: permanent 301 prefix redirects, other assets delegated, unknown API is never HTML',async()=>{
 const {createHandler}=await load(),h=createHandler({log:()=>{}});for(const route of ['/linha-de-frente','/linha-de-frente/','/linha-de-frente/demo','/balcao-digital?x=1','/balcao-digital/old']){const r=await h(new Request('https://nexusfluxo.com'+route),env);assert.equal(r.status,301);assert.equal(r.headers.get('location'),'/');}assert.equal(await (await h(new Request('https://nexusfluxo.com/privacidade/'),env)).text(),'asset');assert.equal((await h(new Request('https://nexusfluxo.com/api/unknown'),env)).status,404);
});

test('Worker: segredos com espaço/quebra de linha ou prefixo Bearer viram cabeçalhos limpos; 302 do Access é registrado',async()=>{
 const {createHandler}=await load();const logs=[],calls=[];
 const h=createHandler({now:()=>now,log:e=>logs.push(e),fetchImpl:async(url,options)=>{calls.push(options);return new Response(null,{status:302,headers:{location:'https://nexus.cloudflareaccess.com/login'}});}});
 const env2={...env,TWENTY_API_KEY:'  Bearer synthetic-key'+String.fromCharCode(10),CF_ACCESS_CLIENT_ID:'synthetic-id'+String.fromCharCode(13,10),CF_ACCESS_CLIENT_SECRET:' synthetic-secret ',TURNSTILE_SECRET:undefined};
 const r=await h(req(),env2);assert.equal(r.status,502);
 assert.equal(calls[0].headers.authorization,'Bearer synthetic-key');assert.equal(calls[0].headers['CF-Access-Client-Id'],'synthetic-id');assert.equal(calls[0].headers['CF-Access-Client-Secret'],'synthetic-secret');assert.equal(calls[0].redirect,'manual');
 assert.ok(logs.some(e=>e.status===302),JSON.stringify(logs));
});
