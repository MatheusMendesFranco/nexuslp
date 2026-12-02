import {calculate} from '../dist/js/opportunities.mjs';
const UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const safe=(s,max)=>typeof s==='string'&&s.length<=max&&!/[\u0000-\u001f\u007f]/.test(s);
const json=(status,body,extra={})=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff',...extra}});
const fail=status=>json(status,{ok:false,message:'Não foi possível enviar agora. Tente novamente ou fale pelo WhatsApp.'});
export function validateLead(data,now) {
  if(!data||typeof data!=='object'||Array.isArray(data)||!UUID.test(data.submissionId))throw Error('invalid');
  if(!safe(data.name,120)||data.name.trim().length<2||!safe(data.email,254)||!/^\S+@[^\s@]+\.[^\s@]+$/.test(data.email.trim()))throw Error('invalid');
  if(!safe(data.phone,32)||!/^\+?[\d ()-]+$/.test(data.phone))throw Error('invalid');
  let phone=data.phone.replace(/\D/g,'');if(/^55\d{10,11}$/.test(phone))phone=phone.slice(2);
  if(!/^[1-9]\d(?:[2-9]\d{7}|9\d{8})$/.test(phone))throw Error('invalid');
  if(typeof data.website!=='string'||data.website.trim()||!Number.isFinite(data.startedAt)||now-data.startedAt<2500||now-data.startedAt>7200000)throw Error('invalid');
  if(!['hero','final'].includes(data.origin)||!['/','/index.html'].includes(data.page))throw Error('invalid');
  const attribution={};for(const key of ['utm_source','utm_medium','utm_campaign','utm_term','utm_content','fbclid']){
    if(data.attribution?.[key]!==undefined){if(!safe(data.attribution[key],200))throw Error('invalid');attribution[key]=data.attribution[key];}
  }
  let simulation=null;
  if(data.simulation!=null){if(typeof data.simulation.used!=='boolean')throw Error('invalid');simulation={...calculate(data.simulation),used:data.simulation.used};}
  if(data.turnstileToken!==undefined&&!safe(data.turnstileToken,2048))throw Error('invalid');
  return {submissionId:data.submissionId,name:data.name.trim(),email:data.email.trim().toLowerCase(),phone,origin:data.origin,page:data.page,attribution,simulation,turnstileToken:data.turnstileToken||''};
}
async function readBody(request) {
  if(Number(request.headers.get('content-length')||0)>8192)throw Error('large');
  const reader=request.body?.getReader();if(!reader)throw Error('invalid');
  const chunks=[];let length=0;
  try{for(;;){const {value,done}=await reader.read();if(done)break;length+=value.length;if(length>8192){await reader.cancel();throw Error('large');}chunks.push(value);}}
  finally{reader.releaseLock();}
  const bytes=new Uint8Array(length);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
  return JSON.parse(new TextDecoder().decode(bytes));
}
const md=value=>String(value).replace(/[\\`*_{}\[\]()<>#!|]/g,'\\$&');
export function noteBody(lead,origin) {
  const lines=['Origem: formulário do site Nexus','Página: '+origin+lead.page,'Formulário: '+lead.origin,'Envio: '+lead.submissionId];
  for(const [key,value] of Object.entries(lead.attribution))lines.push(key+': '+md(value));
  const s=lead.simulation;if(s){lines.push('Simulação utilizada: '+(s.used?'sim':'não'),`Leads/mês: ${s.leads}; sem acompanhamento: ${s.neglect}%; conversão estimada: ${s.conversion}%; ticket: R$ ${s.ticket}`,`Oportunidades negligenciadas: ${s.neglected}; vendas potenciais: ${s.sales}; faturamento bruto potencial mensal: R$ ${s.monthly}; anual: R$ ${s.annual}`,'Simulação hipotética; não é lucro nem garantia de resultado.');}
  return lines.join('\n\n');
}
export function createHandler({fetchImpl=(...args)=>fetch(...args),now=()=>Date.now()}={}) {
  // Best effort, per isolate, bounded and short-lived; never log these structures.
  const rates=new Map(),jobs=new Map();
  function prune(map,ttl,max){for(const [key,row] of map)if(now()-row.at>ttl)map.delete(key);return map.size<max;}
  async function handler(request,env) {
    const url=new URL(request.url);
    if(url.pathname.startsWith('/linha-de-frente')||url.pathname.startsWith('/balcao-digital'))return new Response(null,{status:301,headers:{location:'/'}});
    if(!url.pathname.startsWith('/api/'))return env.ASSETS.fetch(request);
    if(url.pathname==='/api/lead-config'&&request.method==='GET')return json(200,{turnstileEnabled:!!env.TURNSTILE_SECRET,siteKey:env.TURNSTILE_SECRET?String(env.TURNSTILE_SITE_KEY||''):''});
    if(url.pathname!=='/api/lead')return fail(404);
    if(request.method!=='POST')return json(405,{ok:false},{allow:'POST'});
    if(request.headers.get('origin')!==url.origin)return fail(403);
    if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))return fail(415);
    const ip=request.headers.get('cf-connecting-ip')||'unknown';
    // Ephemeral IP bucket; removed after 60 seconds, not persisted or logged.
    if(!prune(rates,60000,2000)&&!rates.has(ip))return fail(429);
    const rate=rates.get(ip)||{at:now(),count:0};rate.count++;rates.set(ip,rate);
    if(rate.count>8)return json(429,{ok:false},{'retry-after':'60'});
    let lead;
    try{lead=validateLead(await readBody(request),now());}catch(error){return fail(error.message==='large'?413:400);}
    let base;
    try{base=new URL(env.TWENTY_URL);if(base.protocol!=='https:'||base.hostname!=='twenty.nexusfluxo.com'||base.pathname!=='/'||base.search||base.hash||base.username||base.password||base.port)throw Error();}catch{return fail(503);}
    if(!env.TWENTY_API_KEY||!env.CF_ACCESS_CLIENT_ID||!env.CF_ACCESS_CLIENT_SECRET)return fail(503);
    const fingerprint=JSON.stringify({...lead,startedAt:undefined,turnstileToken:undefined});
    prune(jobs,600000,500);
    let job=jobs.get(lead.submissionId);
    if(job&&job.fingerprint!==fingerprint)return fail(409);
    if(env.TURNSTILE_SECRET&&!job){
      if(!env.TURNSTILE_SITE_KEY||!lead.turnstileToken)return fail(400);
      try{const response=await fetchImpl('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',body:new URLSearchParams({secret:env.TURNSTILE_SECRET,response:lead.turnstileToken,remoteip:ip}),signal:AbortSignal.timeout(8000)});const result=await response.json();if(!response.ok||result.success!==true||result.hostname!==url.hostname)return fail(400);}catch{return fail(503);}
    }
    if(!job){if(!prune(jobs,600000,500))return fail(503);job={at:now(),fingerprint,person:null,note:null,target:null,promise:null,complete:false};jobs.set(lead.submissionId,job);}
    if(job.complete)return json(200,{ok:true,submissionId:lead.submissionId});
    if(!job.promise){
      job.promise=(async()=>{
        async function create(object,singular,fields){
          const response=await fetchImpl(base.origin+'/rest/'+object,{method:'POST',headers:{authorization:'Bearer '+env.TWENTY_API_KEY,'CF-Access-Client-Id':env.CF_ACCESS_CLIENT_ID,'CF-Access-Client-Secret':env.CF_ACCESS_CLIENT_SECRET,'content-type':'application/json'},body:JSON.stringify(fields),redirect:'error',signal:AbortSignal.timeout(8000)});
          if(!response.ok)throw Error('upstream');
          const data=await response.json(),record=data.data?.['create'+singular];if(!UUID.test(record?.id))throw Error('upstream_shape');return record.id;
        }
        const [firstName,...rest]=lead.name.split(/\s+/);
        job.person ||= await create('people','Person',{name:{firstName,lastName:rest.join(' ')},emails:{primaryEmail:lead.email},phones:{primaryPhoneNumber:lead.phone,primaryPhoneCallingCode:'+55',primaryPhoneCountryCode:'BR'}});
        job.note ||= await create('notes','Note',{title:'Contato pelo site Nexus',bodyV2:{markdown:noteBody(lead,url.origin)}});
        job.target ||= await create('noteTargets','NoteTarget',{noteId:job.note,targetPersonId:job.person});
        job.complete=true;
      })();
    }
    try{await job.promise;return json(201,{ok:true,submissionId:lead.submissionId});}
    catch{return fail(502);}
    finally{job.promise=null;}
  }
  return handler;
}
const handler=createHandler();
export default {fetch:handler};
