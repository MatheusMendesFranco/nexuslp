const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {environment}=require('./dom.cjs');

async function setup({fail=false}={}){
 const model=await import('../dist/js/opportunities.mjs'),utils=await import('../dist/js/form-utils.mjs');
 const env=environment(fs.readFileSync('dist/index.html','utf8'),{reduced:true});
 const forms=env.document.querySelectorAll('[data-lead-form]');
 for(const form of forms){
  form.elements=Object.fromEntries(form.querySelectorAll('input[name]').map(input=>{input.value=input.getAttribute('value')||'';return [input.getAttribute('name'),input];}));
  Object.assign(form.elements.name,{value:'Pessoa Teste'});Object.assign(form.elements.email,{value:'synthetic@example.org'});Object.assign(form.elements.phone,{value:'21999999900'});
  form.reportValidity=()=>true;form.scrollIntoView=()=>{};
 }
 const select=env.document.querySelector.bind(env.document);
 env.document.querySelector=selector=>{
  if(selector==='a[href="#form-hero"]')return env.document.querySelectorAll('a').find(el=>el.getAttribute('href')==='#form-hero');
  const choice=selector.match(/^\[data-sim-choice="(\w+)"\]:checked$/);
  if(!choice)return select(selector);
  const input=env.document.querySelectorAll(`[data-sim-choice="${choice[1]}"]`).find(el=>el.hasAttribute('checked'));
  input.nextElementSibling=input.parentElement.querySelector('span');return input;
 };
 let release,calls=0;
 const submission=new Promise((resolve,reject)=>{release=()=>fail?reject(Error('mock network error')):resolve({ok:true});});
 Object.assign(env.window,model,utils,{
  formClock:previous=>utils.formClock(previous,env.dateNow),URLSearchParams,
  createSubmissionController:()=>({submit:()=>{calls++;return submission;}}),
  fetch:async()=>({ok:true,json:async()=>({turnstileEnabled:false,siteKey:''})})
 });
 env.run(fs.readFileSync('dist/js/site-v11.mjs','utf8').replace(/^import .*;\r?\n/gm,''));
 await new Promise(setImmediate);
 const submit=form=>form.listeners.submit[0]({preventDefault(){}});
 return {env,forms,submit,release,calls:()=>calls};
}

test('Launch form feedback: native validation and early submission show error without sending',async()=>{
 const {forms,submit,calls}=await setup(),form=forms[0],status=form.querySelector('[data-form-status]');
 form.listeners.invalid[0]({target:{validationMessage:'Native validation message'}});
 assert.equal(status.dataset.state,'error');assert.equal(status.textContent,'Native validation message');
 await submit(form);assert.equal(status.dataset.state,'error');assert.match(status.textContent,/Aguarde/);assert.equal(calls(),0);
});

test('Launch form feedback: pending request is busy, acknowledgement marks both forms successful',async()=>{
 const {env,forms,submit,release,calls}=await setup(),form=forms[0],status=form.querySelector('[data-form-status]');
 form.listeners.focusin[0]();env.advanceTime(3000);const pending=submit(form);await new Promise(setImmediate);
 assert.equal(status.dataset.state,'busy');assert.equal(form.getAttribute('aria-busy'),'true');assert.equal(calls(),1);
 assert.ok(forms.every(f=>f.querySelector('button[type="submit"]').disabled));
 release();await pending;
 for(const f of forms){assert.equal(f.querySelector('[data-form-status]').dataset.state,'success');assert.match(f.querySelector('[data-form-status]').textContent,/Recebemos/);}
 assert.equal(form.hasAttribute('aria-busy'),false);
});

test('Launch form feedback: failed request returns to error and enables retry and WhatsApp fallback',async()=>{
 const {env,forms,submit,release}=await setup({fail:true}),form=forms[1];
 form.listeners.focusin[0]();env.advanceTime(3000);const pending=submit(form);await new Promise(setImmediate);release();await pending;
 assert.equal(form.querySelector('[data-form-status]').dataset.state,'error');assert.match(form.querySelector('[data-form-status]').textContent,/Não foi possível/);
 assert.equal(form.querySelector('[data-form-fallback]').hidden,false);assert.equal(form.hasAttribute('aria-busy'),false);assert.ok(forms.every(f=>!f.querySelector('button[type="submit"]').disabled));
});

test('Launch contrast: CTA text and fill, error text, placeholders and selected chips meet thresholds',()=>{
 const css=fs.readFileSync('dist/css/variables.css','utf8');
 const parse=block=>Object.fromEntries([...block.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(m=>[m[1],m[2].trim()]));
 const dark=parse(css.match(/:root\s*\{([\s\S]*?)\n\}/)[1]),light={...dark,...parse(css.match(/:root\[data-theme="light"\]\s*\{([\s\S]*?)\n\}/)[1])};
 const resolve=(s,vars)=>s.replace(/var\((--[\w-]+)\)/g,(_,key)=>resolve(vars[key],vars));
 const rgb=s=>s.match(/[a-f\d]{2}/gi).map(x=>parseInt(x,16));
 const luminance=rgb=>rgb.map(x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4;}).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
 const ratio=(a,b)=>{const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
 for(const vars of [dark,light]){
  const color=key=>rgb(resolve(vars['--nx-'+key],vars));
  for(const surface of ['surface','void-soft','surface-2'])assert.ok(ratio(color('danger'),color(surface))>=4.5);
  assert.ok(ratio(color('dim'),color('void-soft'))>=4.5);assert.ok(ratio(color('text'),color('surface-2'))>=4.5);
 }
 const stops=[...light['--nx-cta-gradient'].matchAll(/#[a-f\d]{6}/gi)].map(m=>rgb(m[0])),ink=rgb(resolve(light['--nx-ink-on-cta'],light));
 for(let i=0;i<=1000;i++){
  const fill=stops[0].map((v,k)=>v+(stops[1][k]-v)*i/1000);assert.ok(ratio(ink,fill)>=4.5);
  for(const surface of ['void','surface','surface-2'])assert.ok(ratio(fill,rgb(light['--nx-'+surface]))>=3);
 }
 // The existing 2px outline offset puts the ring against the surface, separated from the fill.
 for(const surface of ['void','surface','surface-2'])assert.ok(ratio(rgb(resolve(light['--nx-cta-focus'],light)),rgb(light['--nx-'+surface]))>=3);
});
