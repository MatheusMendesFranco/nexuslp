import {calculate,displaySimulation,initial,limits,parseNumber} from './opportunities.mjs';
import {uuid,maskPhone,formClock,attempt} from './form-utils.mjs';
import {createSubmissionController} from './lead-client.mjs';
const number=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:2});
const currency=new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL',maximumFractionDigits:0});
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const forms=[...document.querySelectorAll('[data-lead-form]')];
let values={...initial},used=false,interactionTimer,animation=0,lastResults=calculate(initial),sending=false,finished=false;
const starts=new Map(),attempts=new Map();for(const f of forms){f.elements.submissionId.value=uuid();const touch=()=>{const at=formClock(starts.get(f));starts.set(f,at);f.elements.startedAt.value=String(at);};f.addEventListener('focusin',touch);f.addEventListener('input',touch);}
function hidden(){for(const f of forms){for(const key of Object.keys(limits))f.elements['sim_'+key].value=String(values[key]);f.elements.sim_used.value=String(used);}}
function show(result){lastResults={...result};result=displaySimulation(result);for(const el of document.querySelectorAll('[data-sim-result]')){const key=el.dataset.simResult;el.textContent=['monthly','annual'].includes(key)?currency.format(result[key]):number.format(result[key]);}}
function render(){const result=calculate(values);cancelAnimationFrame(animation);const from={...lastResults};const start=performance.now();
 function tick(t){const q=reduced?1:Math.min(1,(t-start)/220);const next={};for(const k of ['neglected','sales','monthly','annual'])next[k]=from[k]+(result[k]-from[k])*q;show(next);if(q<1)animation=requestAnimationFrame(tick);}
 if(reduced)show(result);else animation=requestAnimationFrame(tick);
 const followed=100-values.neglect;document.querySelector('[data-sim-bar]').style.width=followed+'%';const distribution=`${number.format(followed)}% acompanhados · ${number.format(values.neglect)}% negligenciados`;
 document.querySelector('[data-sim-followed-label]').textContent=number.format(followed)+'% acompanhados';document.querySelector('[data-sim-neglected-label]').textContent=number.format(values.neglect)+'% negligenciados';document.querySelector('.nx-sim-bar').setAttribute('aria-label',distribution);
 const displayed=displaySimulation(result);const message=`Olá! Fiz a simulação da Nexus: ${number.format(values.leads)} leads/mês, ${number.format(values.neglect)}% sem acompanhamento, conversão estimada de ${number.format(values.conversion)}%, ticket de ${currency.format(values.ticket)}. Potencial bruto: ${currency.format(displayed.monthly)}/mês e ${currency.format(displayed.annual)}/ano. Quero conversar sobre minha operação.`;
 document.querySelector('[data-sim-whatsapp]').href='https://wa.me/5521972599900?text='+encodeURIComponent(message);hidden();
}
for(const el of document.querySelectorAll('[data-sim-range],[data-sim-number]'))el.addEventListener('input',()=>{
 const key=el.dataset.simRange||el.dataset.simNumber;const value=el.dataset.simRange?Number(el.value):parseNumber(el.value);
 try{calculate({...values,[key]:value});}catch{el.setCustomValidity('Informe um valor dentro dos limites indicados.');el.setAttribute('aria-invalid','true');document.querySelector(`[data-sim-error="${key}"]`).textContent=`Informe um valor entre ${number.format(limits[key][0])} e ${number.format(limits[key][1])}. Os resultados mantêm o último valor válido.`;return;}
 el.setCustomValidity('');el.removeAttribute('aria-invalid');values[key]=value;used=true;
 const range=document.querySelector(`[data-sim-range="${key}"]`);const min=Number(range.min),max=Number(range.max),step=Number(range.step);range.value=String(Math.min(max,Math.max(min,min+Math.round((value-min)/step)*step)));
 if(el.dataset.simRange)document.querySelector(`[data-sim-number="${key}"]`).value=number.format(value);
 const manual=document.querySelector(`[data-sim-number="${key}"]`);manual.setCustomValidity('');manual.removeAttribute('aria-invalid');document.querySelector(`[data-sim-error="${key}"]`).textContent='';
 render();clearTimeout(interactionTimer);interactionTimer=setTimeout(()=>{window.NEXUS?.track?.('simulator_interaction',{action:'change',origin:'simulator'});document.querySelector('[data-sim-live]').textContent='Faturamento bruto potencial mensal: '+currency.format(calculate(values).monthly);},600);
});
function focusForm(form){form.scrollIntoView({behavior:reduced?'auto':'smooth',block:'start'});form.elements.name.focus({preventScroll:true});}
document.querySelector('[data-sim-cta]').addEventListener('click',e=>{e.preventDefault();if([...document.querySelectorAll('[data-sim-number]')].some(el=>!el.reportValidity()))return;used=true;hidden();window.NEXUS?.track?.('simulator_cta',{origin:'simulator'});focusForm(document.querySelector('#form-final'));});
document.querySelector('a[href="#form-hero"]').addEventListener('click',e=>{e.preventDefault();focusForm(document.querySelector('#form-hero'));});
for(const form of forms)form.elements.phone.addEventListener('input',()=>{form.elements.phone.value=maskPhone(form.elements.phone.value);});
const controller=createSubmissionController({confirmed:(id,origin)=>window.NEXUS?.confirmLead?.(id,origin)});
let config=null,configError=false;const tokens=new Map(),widgets=new Map();
const configuration=fetch('/api/lead-config',{credentials:'same-origin'}).then(r=>{if(!r.ok)throw Error();return r.json();}).catch(()=>({turnstileEnabled:false,siteKey:''})).then(async c=>{
 config=c;if(!c.turnstileEnabled)return;
 if(!/^[\w-]{10,100}$/.test(c.siteKey||''))throw Error();
 await new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';script.async=true;script.onload=resolve;script.onerror=reject;document.head.append(script);});
 for(const form of forms)widgets.set(form,window.turnstile.render(form.querySelector('[data-turnstile]'),{sitekey:c.siteKey,size:'flexible',callback:token=>tokens.set(form,token),'expired-callback':()=>tokens.delete(form),'error-callback':()=>tokens.delete(form)}));
}).catch(()=>{configError=true;});
for(const form of forms)form.addEventListener('submit',async event=>{
 event.preventDefault();if(sending||finished)return;
 const status=form.querySelector('[data-form-status]'),fallback=form.querySelector('[data-form-fallback]');
 if(!form.reportValidity())return;
 if(starts.get(form)==null||Date.now()-starts.get(form)<2500){status.textContent='Aguarde um instante antes de enviar.';return;}
 sending=true;for(const f of forms){f.querySelector('button[type="submit"]').disabled=true;}form.setAttribute('aria-busy','true');status.textContent='Enviando...';fallback.hidden=true;
 try{
  await configuration;if(configError||!config)throw Error();
  if(config.turnstileEnabled&&!tokens.get(form)){status.textContent='Confirme a verificação de segurança antes de enviar.';return;}
  const attribution={};const query=new URLSearchParams(location.search);for(const key of ['utm_source','utm_medium','utm_campaign','utm_term','utm_content','fbclid']){if(key==='fbclid'&&!window.NEXUS?.consent?.get().marketing)continue;const v=query.get(key);if(v)attribution[key]=v.slice(0,200);}
  const payload={submissionId:form.elements.submissionId.value,startedAt:Number(form.elements.startedAt.value),name:form.elements.name.value.trim(),email:form.elements.email.value.trim(),phone:form.elements.phone.value,website:form.elements.website.value,origin:form.dataset.origin,page:location.pathname,attribution,simulation:used?{...values,used:true}:null,turnstileToken:tokens.get(form)||''};
  const next=attempt(attempts.get(form),payload);attempts.set(form,next);payload.submissionId=next.id;form.elements.submissionId.value=next.id;
  await controller.submit(payload);finished=true;
  for(const f of forms)f.querySelector('[data-form-status]').textContent='Recebemos seu contato. Obrigado por falar com a Nexus.';
 }catch{if(widgets.has(form)){window.turnstile?.reset(widgets.get(form));tokens.delete(form);}status.textContent='Não foi possível enviar agora. Tente novamente ou fale pelo WhatsApp.';fallback.hidden=false;}
 finally{sending=false;form.removeAttribute('aria-busy');for(const f of forms)f.querySelector('button[type="submit"]').disabled=finished;}
});
render();
for(const form of forms)form.querySelector('button[type="submit"]').disabled=false;

// Mobile: keep the monthly revenue in view while the controls are on screen and the results panel is not.
{const peek=document.querySelector("[data-sim-peek]"),controls=document.querySelector(".nx-sim-controls"),results=document.querySelector(".nx-sim-results");if(peek&&controls&&results&&"IntersectionObserver" in window){let c=false,r=false;const sync=()=>peek.classList.toggle("is-visible",c&&!r);new IntersectionObserver(es=>{for(const e of es)c=e.isIntersecting;sync();}).observe(controls);new IntersectionObserver(es=>{for(const e of es)r=e.isIntersecting;sync();}).observe(results);}}
