import {calculate,initial,limits,parseNumber} from './opportunities.mjs';
import {createSubmissionController} from './lead-client.mjs';
const number=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:2});
const currency=new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL',maximumFractionDigits:0});
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const forms=[...document.querySelectorAll('[data-lead-form]')];
let values={...initial},used=false,interactionTimer,animation=0,lastResults=calculate(initial),sending=false,finished=false;
const starts=new Map();for(const f of forms){starts.set(f,Date.now());f.elements.startedAt.value=String(Date.now());f.elements.submissionId.value=crypto.randomUUID();}
function hidden(){for(const f of forms){for(const key of Object.keys(limits))f.elements['sim_'+key].value=String(values[key]);f.elements.sim_used.value=String(used);}}
function show(result){lastResults={...result};for(const el of document.querySelectorAll('[data-sim-result]')){const key=el.dataset.simResult;el.textContent=['monthly','annual'].includes(key)?currency.format(result[key]):number.format(result[key]);}}
function render(){const result=calculate(values);cancelAnimationFrame(animation);const from={...lastResults};const start=performance.now();
 function tick(t){const q=reduced?1:Math.min(1,(t-start)/220);const next={};for(const k of ['neglected','sales','monthly','annual'])next[k]=from[k]+(result[k]-from[k])*q;show(next);if(q<1)animation=requestAnimationFrame(tick);}
 if(reduced)show(result);else animation=requestAnimationFrame(tick);
 const followed=100-values.neglect;document.querySelector('[data-sim-bar]').style.width=followed+'%';const distribution=`${number.format(followed)}% acompanhados · ${number.format(values.neglect)}% negligenciados`;
 document.querySelector('[data-sim-distribution]').textContent=distribution;document.querySelector('.nx-sim-bar').setAttribute('aria-label',distribution);
 const message=`Olá! Fiz a simulação da Nexus: ${number.format(values.leads)} leads/mês, ${number.format(values.neglect)}% sem acompanhamento, conversão estimada de ${number.format(values.conversion)}%, ticket de ${currency.format(values.ticket)}. Potencial bruto: ${currency.format(result.monthly)}/mês e ${currency.format(result.annual)}/ano. Quero conversar sobre minha operação.`;
 document.querySelector('[data-sim-whatsapp]').href='https://wa.me/5521972599900?text='+encodeURIComponent(message);hidden();
}
for(const el of document.querySelectorAll('[data-sim-range],[data-sim-number]'))el.addEventListener('input',()=>{
 const key=el.dataset.simRange||el.dataset.simNumber;const value=el.dataset.simRange?Number(el.value):parseNumber(el.value);
 try{calculate({...values,[key]:value});}catch{el.setCustomValidity('Informe um valor dentro dos limites indicados.');el.setAttribute('aria-invalid','true');document.querySelector(`[data-sim-error="${key}"]`).textContent=`Informe um valor entre ${number.format(limits[key][0])} e ${number.format(limits[key][1])}. Os resultados mantêm o último valor válido.`;return;}
 el.setCustomValidity('');el.removeAttribute('aria-invalid');values[key]=value;used=true;
 document.querySelector(`[data-sim-range="${key}"]`).value=String(value);
 if(el.dataset.simRange)document.querySelector(`[data-sim-number="${key}"]`).value=number.format(value);
 const manual=document.querySelector(`[data-sim-number="${key}"]`);manual.setCustomValidity('');manual.removeAttribute('aria-invalid');document.querySelector(`[data-sim-error="${key}"]`).textContent='';
 render();clearTimeout(interactionTimer);interactionTimer=setTimeout(()=>{window.NEXUS?.track?.('simulator_interaction',{action:'change',origin:'simulator'});document.querySelector('[data-sim-live]').textContent='Faturamento bruto potencial mensal: '+currency.format(calculate(values).monthly);},600);
});
function focusForm(form){form.scrollIntoView({behavior:reduced?'auto':'smooth',block:'start'});form.elements.name.focus({preventScroll:true});}
document.querySelector('[data-sim-cta]').addEventListener('click',e=>{e.preventDefault();if([...document.querySelectorAll('[data-sim-number]')].some(el=>!el.reportValidity()))return;used=true;hidden();window.NEXUS?.track?.('simulator_cta',{origin:'simulator'});focusForm(document.querySelector('#form-final'));});
document.querySelector('a[href="#form-hero"]').addEventListener('click',e=>{e.preventDefault();focusForm(document.querySelector('#form-hero'));});
for(const form of forms)form.elements.phone.addEventListener('input',()=>{let d=form.elements.phone.value.replace(/\D/g,'');if(/^55\d{10,11}$/.test(d))d=d.slice(2);d=d.slice(0,11);form.elements.phone.value=d.length>2?'('+d.slice(0,2)+') '+d.slice(2,-4)+(d.length>6?'-':'')+d.slice(Math.max(2,d.length-4)):'('+d;});
const controller=createSubmissionController({confirmed:(id,origin)=>window.NEXUS?.confirmLead?.(id,origin)});
let config=null,configError=false;const tokens=new Map(),widgets=new Map();
const configuration=fetch('/api/lead-config',{credentials:'same-origin'}).then(r=>{if(!r.ok)throw Error();return r.json();}).then(async c=>{
 config=c;if(!c.turnstileEnabled)return;
 if(!/^[\w-]{10,100}$/.test(c.siteKey||''))throw Error();
 await new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';script.async=true;script.onload=resolve;script.onerror=reject;document.head.append(script);});
 for(const form of forms)widgets.set(form,window.turnstile.render(form.querySelector('[data-turnstile]'),{sitekey:c.siteKey,size:'flexible',callback:token=>tokens.set(form,token),'expired-callback':()=>tokens.delete(form),'error-callback':()=>tokens.delete(form)}));
}).catch(()=>{configError=true;});
for(const form of forms)form.addEventListener('submit',async event=>{
 event.preventDefault();if(sending||finished)return;
 const status=form.querySelector('[data-form-status]'),fallback=form.querySelector('[data-form-fallback]');
 if(!form.reportValidity())return;
 if(Date.now()-starts.get(form)<2500){status.textContent='Aguarde um instante antes de enviar.';return;}
 sending=true;for(const f of forms){f.querySelector('button[type="submit"]').disabled=true;}form.setAttribute('aria-busy','true');status.textContent='Enviando...';fallback.hidden=true;
 try{
  await configuration;if(configError||!config)throw Error();
  if(config.turnstileEnabled&&!tokens.get(form)){status.textContent='Confirme a verificação de segurança antes de enviar.';return;}
  const attribution={};const query=new URLSearchParams(location.search);for(const key of ['utm_source','utm_medium','utm_campaign','utm_term','utm_content','fbclid']){if(key==='fbclid'&&!window.NEXUS?.consent?.get().marketing)continue;const v=query.get(key);if(v)attribution[key]=v.slice(0,200);}
  const payload={submissionId:form.elements.submissionId.value,startedAt:Number(form.elements.startedAt.value),name:form.elements.name.value.trim(),email:form.elements.email.value.trim(),phone:form.elements.phone.value,website:form.elements.website.value,origin:form.dataset.origin,page:location.pathname,attribution,simulation:{...values,used},turnstileToken:tokens.get(form)||''};
  await controller.submit(payload);finished=true;
  for(const f of forms)f.querySelector('[data-form-status]').textContent='Recebemos seu contato. Obrigado por falar com a Nexus.';
 }catch{if(widgets.has(form)){window.turnstile?.reset(widgets.get(form));tokens.delete(form);}status.textContent='Não foi possível enviar agora. Tente novamente ou fale pelo WhatsApp.';fallback.hidden=false;}
 finally{sending=false;form.removeAttribute('aria-busy');for(const f of forms)f.querySelector('button[type="submit"]').disabled=finished;}
});
render();
for(const form of forms)form.querySelector('button[type="submit"]').disabled=false;
