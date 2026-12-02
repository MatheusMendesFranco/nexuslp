const {test}=require('node:test');
const assert=require('node:assert/strict');
const load=()=>import('../worker/index.js');
const id='11111111-1111-4111-8111-111111111111',now=1800000000000;
const env={TWENTY_URL:'https://twenty.nexusfluxo.com',TWENTY_API_KEY:'synthetic-key',CF_ACCESS_CLIENT_ID:'synthetic-client',CF_ACCESS_CLIENT_SECRET:'synthetic-secret',ASSETS:{fetch:async()=>new Response('asset')}};
const input=(extra={})=>({submissionId:id,name:'Pessoa Exemplo',email:'synthetic@example.org',phone:'(21) 99999-9900',website:'',startedAt:now-3000,origin:'hero',page:'/',attribution:{utm_source:'teste',fbclid:'sintetico'},simulation:{leads:600,neglect:15,conversion:10,ticket:1000,used:true,monthly:999999999},...extra});
function req(body=input(),options={}){return new Request('https://nexusfluxo.com/api/lead',{method:'POST',headers:{origin:'https://nexusfluxo.com','content-type':'application/json','cf-connecting-ip':'192.0.2.1',...options.headers},body:JSON.stringify(body),...options});}
const reply=(kind)=>Response.json({data:{['create'+kind]:{id}}});
function mocked(){const calls=[];return {calls,fetchImpl:async(url,options)=>{calls.push({url,options});return reply(url.endsWith('people')?'Person':url.endsWith('notes')?'Note':'NoteTarget');}};}
test('Worker: Person + Note + target, scoped server headers, recomputed simulation and sanitized success',async()=>{
 const {createHandler,validateLead}=await load(),mock=mocked(),handle=createHandler({...mock,now:()=>now});assert.equal(validateLead(input({page:'/index.html'}),now).page,'/index.html');const r=await handle(req(),env);
 assert.equal(r.status,201);assert.deepEqual(await r.json(),{ok:true,submissionId:id});assert.equal(mock.calls.length,3);
 const person=JSON.parse(mock.calls[0].options.body);assert.deepEqual(person.name,{firstName:'Pessoa',lastName:'Exemplo'});assert.equal(person.phones.primaryPhoneCountryCode,'BR');assert.equal(person.phones.primaryPhoneNumber,'21999999900');
 const note=JSON.parse(mock.calls[1].options.body).bodyV2.markdown;assert.match(note,/mensal: R\$ 9000; anual: R\$ 108000/);assert.doesNotMatch(note,/999999999/);assert.match(note,/utm_source: teste/);
 assert.deepEqual(JSON.parse(mock.calls[2].options.body),{noteId:id,targetPersonId:id});
 for(const call of mock.calls){assert.equal(call.options.redirect,'error');assert.equal(call.options.headers['CF-Access-Client-Secret'],'synthetic-secret');assert.equal(call.options.headers.authorization,'Bearer synthetic-key');}
 assert.equal(r.headers.get('cache-control'),'no-store');
});
test('Worker: repeats and concurrent sends share one job, no extra CRM writes',async()=>{
 const {createHandler}=await load(),mock=mocked(),handle=createHandler({...mock,now:()=>now});const responses=await Promise.all([handle(req(),env),handle(req(),env)]);assert.ok(responses.every(r=>r.ok));assert.equal(mock.calls.length,3);assert.equal((await handle(req(),env)).status,200);assert.equal(mock.calls.length,3);assert.equal((await handle(req(input({name:'Outra Pessoa'})),env)).status,409);
});
test('Worker: partial target failure resumes without creating Person/Note again; no raw exception leaks',async()=>{
 const {createHandler}=await load(),calls=[];let failed=false;const handle=createHandler({now:()=>now,fetchImpl:async(url,options)=>{calls.push(url);if(url.endsWith('noteTargets')&&!failed){failed=true;throw Error('synthetic-secret synthetic@example.org internal body');}return reply(url.endsWith('people')?'Person':url.endsWith('notes')?'Note':'NoteTarget');}});
 const bad=await handle(req(),env);assert.equal(bad.status,502);assert.doesNotMatch(await bad.text(),/synthetic|internal|Twenty/);assert.equal((await handle(req(),env)).status,201);assert.equal(calls.filter(x=>x.endsWith('/people')).length,1);assert.equal(calls.filter(x=>x.endsWith('/notes')).length,1);
});
test('Worker: invalid values, honeypot, timing, foreign phone and oversized JSON never call Twenty',async()=>{
 const {createHandler}=await load();let calls=0;
 const cases=[{name:''},{name:'x'.repeat(121)},{email:'bad'},{phone:'+12025550123'},{website:'spam'},{startedAt:now-100},{startedAt:now-7200001},{attribution:{utm_source:'x'.repeat(201)}},{simulation:{leads:100001,neglect:15,conversion:10,ticket:1000,used:true}},{simulation:{leads:600,neglect:101,conversion:10,ticket:1000,used:true}},{submissionId:'bad'}];
 for(const extra of cases){const handle=createHandler({now:()=>now,fetchImpl:async()=>{calls++;throw Error();}});assert.equal((await handle(req(input(extra)),env)).status,400,JSON.stringify(extra));}
 const h=createHandler({now:()=>now,fetchImpl:async()=>{calls++;}});assert.equal((await h(req(input({extra:'x'.repeat(9000)})),env)).status,413);assert.equal(calls,0);
});
test('Worker: same-origin JSON POST only, missing secrets/config fail closed',async()=>{
 const {createHandler}=await load();const mock=mocked(),handle=createHandler({...mock,now:()=>now});
 assert.equal((await handle(req(input(),{headers:{origin:'https://other.example','content-type':'application/json'}}),env)).status,403);
 assert.equal((await handle(new Request('https://nexusfluxo.com/api/lead'),env)).status,405);
 assert.equal((await handle(req(input(),{headers:{origin:'https://nexusfluxo.com','content-type':'text/plain'}}),env)).status,415);
 assert.equal((await handle(req(),{...env,TWENTY_API_KEY:''})).status,503);assert.equal((await handle(req(),{...env,TWENTY_URL:'https://example.org'})).status,503);assert.equal(mock.calls.length,0);
});
test('Worker: bounded best-effort IP rate limit responds 429 and expires',async()=>{
 const {createHandler}=await load();let t=now;const handle=createHandler({now:()=>t,fetchImpl:async()=>{throw Error();}});
 for(let i=0;i<8;i++)assert.equal((await handle(req(input({website:'bot'})),env)).status,400);
 const limit=await handle(req(),env);assert.equal(limit.status,429);assert.equal(limit.headers.get('retry-after'),'60');t+=61000;assert.equal((await handle(req(input({website:'bot'})),env)).status,400);
});
test('Worker: Turnstile off by default, on requires verified hostname/token and no secret in config',async()=>{
 const {createHandler}=await load();let calls=0;const handle=createHandler({now:()=>now,fetchImpl:async(url)=>{calls++;return url.includes('siteverify')?Response.json({success:true,hostname:'nexusfluxo.com'}):reply(url.endsWith('people')?'Person':url.endsWith('notes')?'Note':'NoteTarget');}});
 const enabled={...env,TURNSTILE_SECRET:'private-turnstile',TURNSTILE_SITE_KEY:'public-site-key'};
 assert.equal((await handle(req(),enabled)).status,400);assert.equal(calls,0);
 assert.equal((await handle(req(input({turnstileToken:'token'})),enabled)).status,201);assert.equal(calls,4);assert.equal((await handle(req(),enabled)).status,200);assert.equal(calls,4,'Completed idempotent retry does not reuse a consumed captcha');
 const config=await handle(new Request('https://nexusfluxo.com/api/lead-config'),enabled);assert.deepEqual(await config.json(),{turnstileEnabled:true,siteKey:'public-site-key'});
 const bad=createHandler({now:()=>now,fetchImpl:async()=>Response.json({success:true,hostname:'other.example'})});assert.equal((await bad(req(input({turnstileToken:'token'})),enabled)).status,400);
});
test('Worker/assets: prefix redirects 301, other assets delegated, unknown API never becomes HTML',async()=>{
 const {createHandler}=await load(),handle=createHandler();for(const route of ['/linha-de-frente','/linha-de-frente/','/linha-de-frente/demo','/balcao-digital?x=1','/balcao-digital/old']){const r=await handle(new Request('https://nexusfluxo.com'+route),env);assert.equal(r.status,301);assert.equal(r.headers.get('location'),'/');}assert.equal(await (await handle(new Request('https://nexusfluxo.com/privacidade/'),env)).text(),'asset');assert.equal((await handle(new Request('https://nexusfluxo.com/api/unknown'),env)).status,404);
});
