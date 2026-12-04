const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const {webcrypto}=require('node:crypto');const {environment}=require('./dom.cjs');

test('R2: production name confirmed, stable compatibility date, explicit exposure and sanitized observability',()=>{
 const c=JSON.parse(fs.readFileSync('wrangler.jsonc','utf8'));assert.equal(c.name,'nexuslp');assert.equal(c.workers_dev,false);assert.equal(c.preview_urls,false);assert.equal(c.observability.enabled,true);assert.equal(c.observability.logs.invocation_logs,false);assert.equal(c.compatibility_date,'2026-11-01');
});
test('R2: privacy pending decisions are comments only, data row has two cells and notices identify operators',()=>{
 const raw=fs.readFileSync('dist/privacidade/index.html','utf8'),visible=raw.replace(/<!--[\s\S]*?-->/g,'');
 assert.doesNotMatch(visible,/\[ADV\]|\[definir/i);assert.doesNotMatch(raw,/\[ADV\]|\[definir/i);assert.match(visible,/id="formulario-site"[\s\S]*Base legal\.[\s\S]*art\. 7º, V[\s\S]*Prazo\.[\s\S]*24 meses/);
 const row=visible.match(/<tr><th scope="row">Formulário de contato do site e simulação vinculada<\/th>(.*?)<\/tr>/s)[0];assert.equal((row.match(/<t[hd][ >]/g)||[]).length,2);for(const word of ['Nome','e-mail','WhatsApp','UTM','valores informados'])assert.ok(row.includes(word));
 assert.match(visible,/Cloudflare Turnstile/);assert.match(visible,/operadora/);
 const d=environment(fs.readFileSync('dist/index.html','utf8')).document;for(const p of d.querySelectorAll('.nx-form-notice'))assert.match(p.textContent,/se você usou o simulador, os valores informados/);
});
test('R2: every study has market/source badge and measured period, authorized copy only',()=>{
 const d=environment(fs.readFileSync('dist/index.html','utf8')).document;assert.equal(d.querySelectorAll('.nx-study-source').length,3);for(const b of d.querySelectorAll('.nx-study-source'))assert.equal(b.textContent,'Estudo de mercado · fonte: Meta');
 for(const [id,period] of [['study-2','nov/2025–fev/2026'],['study-6','jan–out/2025'],['study-10','abr/2024–abr/2025']]){const card=d.querySelector('#'+id);assert.ok(card.textContent.includes(period));assert.match(card.textContent,/Fonte: Meta/);}
 assert.match(d.querySelector('#study-2').textContent,/retorno sobre o investimento 10,7 vezes maior/);assert.match(d.querySelector('#study-6').textContent,/\(ano a ano\)/);
});
test('R2: practical slider scales retain broad manual limits',()=>{
 const d=environment(fs.readFileSync('dist/index.html','utf8')).document;
 for(const [key,min,max,step] of [['leads',1,5000,1],['ticket',10,50000,10],['neglect',0,100,1],['conversion',0,100,1]]){const range=d.querySelector(`[data-sim-range="${key}"]`);for(const [attr,value] of Object.entries({min,max,step}))assert.equal(range.getAttribute(attr),String(value));}
 assert.match(d.querySelector('#simulador').textContent,/100\.000/);assert.match(d.querySelector('#simulador').textContent,/1\.000\.000/);
});
test('R2: unchanged retries preserve ID; corrected name/email/phone or simulation rotate ID',async()=>{
 const {attempt}=await import('../dist/js/form-utils.mjs');const payload={name:'Pessoa',email:'first@example.org',phone:'21999999900',simulation:null};let n=0;const uuid=()=>String(++n),first=attempt(null,payload,uuid);assert.equal(first.id,'1');assert.equal(attempt(first,{...payload},uuid).id,'1');
 for(const patch of [{name:'Outra'},{email:'corrected@example.org'},{phone:'21988888888'},{simulation:{used:true,leads:600}}])assert.notEqual(attempt(first,{...payload,...patch},uuid).id,first.id);
});
test('R2: clock starts on first interaction, survives hours and renews only after 24h; phone can be emptied',async()=>{
 const {formClock,maskPhone}=await import('../dist/js/form-utils.mjs');assert.equal(formClock(undefined,5000),5000);assert.equal(formClock(5000,7205000),5000);assert.equal(formClock(5000,86405001),86405001);
 assert.equal(maskPhone(''),'');assert.equal(maskPhone('+55 (21) 99999-9900'),'(21) 99999-9900');assert.equal(maskPhone('21'),'(21');
 const source=fs.readFileSync('dist/js/site-v11.mjs','utf8');assert.match(source,/addEventListener\('focusin',touch\)/);assert.match(source,/addEventListener\('input',touch\)/);assert.match(source,/simulation:used\?\{.*used:true\}:null/);
});
test('R2: old browser UUID fallback is valid and unique; missing AbortSignal.timeout permits submission',async()=>{
 const {uuid}=await import('../dist/js/form-utils.mjs'),source={getRandomValues:a=>webcrypto.getRandomValues(a)},a=uuid(source),b=uuid(source);assert.match(a,/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);assert.notEqual(a,b);
 const original=AbortSignal.timeout;try{AbortSignal.timeout=undefined;const {createSubmissionController}=await import('../dist/js/lead-client.mjs');const client=createSubmissionController({fetchImpl:async(_url,options)=>{assert.equal(options.signal,undefined);return Response.json({ok:true,submissionId:a});}});assert.equal((await client.submit({submissionId:a})).ok,true);}finally{AbortSignal.timeout=original;}
});
test('R2: displayed annual is twelve rounded monthly and neglected count is integer; CRM stays precise',async()=>{
 const {calculate,displaySimulation}=await import('../dist/js/opportunities.mjs'),exact=calculate({leads:333,neglect:7.5,conversion:8.3,ticket:1499}),shown=displaySimulation(exact);assert.equal(shown.monthly,3107);assert.equal(shown.annual,37284);assert.equal(shown.neglected,25);assert.notEqual(exact.annual,shown.annual);
});
