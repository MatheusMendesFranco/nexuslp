import {calculate} from '../dist/js/opportunities.mjs';
import {phoneVariants,sha256,stableId,personId,CREATION_CONSENTS} from './crm-contract.js';
const BASE='https://twenty.nexusfluxo.com';
const UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
class SubmissionConflict extends Error {}
const safe=(s,max)=>typeof s==='string'&&s.length<=max&&!/[\u0000-\u001f\u007f]/.test(s);
const json=(status,body,extra={})=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff',...extra}});
export function validateLead(data,now) {
  if(!data||typeof data!=='object'||Array.isArray(data)||!UUID.test(data.submissionId))throw Error('invalid');
  if(!safe(data.name,120)||data.name.trim().length<2||!safe(data.email,254)||!/^\S+@[^\s@]+\.[^\s@]+$/.test(data.email.trim()))throw Error('invalid');
  if(!safe(data.phone,32))throw Error('invalid');const phone=phoneVariants(data.phone);if(!phone)throw Error('invalid');
  if(typeof data.website!=='string'||data.website.trim()||!Number.isFinite(data.startedAt)||now-data.startedAt<2500||now-data.startedAt>86400000)throw Error('invalid');
  if(!['hero','final'].includes(data.origin)||!['/','/index.html'].includes(data.page))throw Error('invalid');
  const attribution={};for(const key of ['utm_source','utm_medium','utm_campaign','utm_term','utm_content','fbclid']){
    if(data.attribution?.[key]!==undefined){if(!safe(data.attribution[key],200))throw Error('invalid');attribution[key]=data.attribution[key];}
  }
  let simulation=null;
  if(data.simulation!=null){if(typeof data.simulation.used!=='boolean')throw Error('invalid');if(data.simulation.used)simulation={...calculate(data.simulation),used:true};}
  if(data.turnstileToken!==undefined&&!safe(data.turnstileToken,2048))throw Error('invalid');
  return {submissionId:data.submissionId,name:data.name.trim(),email:data.email.trim().toLowerCase(),phone:phone.national,e164:phone.e164,origin:data.origin,page:data.page,attribution,simulation,turnstileToken:data.turnstileToken||''};
}
async function readBody(request) {
  if(Number(request.headers.get('content-length')||0)>8192)throw Error('large');
  const reader=request.body?.getReader();if(!reader)throw Error('invalid');const chunks=[];let length=0;
  try{for(;;){const {value,done}=await reader.read();if(done)break;length+=value.length;if(length>8192){await reader.cancel();throw Error('large');}chunks.push(value);}}finally{reader.releaseLock();}
  const bytes=new Uint8Array(length);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
  return JSON.parse(new TextDecoder().decode(bytes));
}
// Inline code avoids automatic links, including values which look like URLs.
const inline=value=>'`'+String(value).replace(/[`\\<>]/g,c=>({'`':'&#96;','\\':'&#92;','<':'&lt;','>':'&gt;'}[c]))+'`';
const number=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:2});
export function noteBody(lead,origin) {
  const lines=['Origem: formulário do site Nexus','Página: '+origin+lead.page,'Formulário: '+lead.origin,'Envio: '+lead.submissionId,
    'Contato informado neste envio: '+inline(lead.name)+'; '+inline(lead.email)+'; '+inline(lead.e164)];
  for(const [key,value] of Object.entries(lead.attribution))lines.push(key+': '+inline(value));
  const s=lead.simulation;if(s){const n=v=>number.format(v);lines.push('Simulação utilizada: sim',`Leads/mês: ${n(s.leads)}; sem acompanhamento: ${n(s.neglect)}%; conversão estimada: ${n(s.conversion)}%; ticket: R$ ${n(s.ticket)}`,`Oportunidades negligenciadas: ${n(s.neglected)}; vendas potenciais: ${n(s.sales)}; faturamento bruto potencial mensal: R$ ${n(s.monthly)}; anual: R$ ${n(s.annual)}`,'Simulação hipotética; não é lucro nem garantia de resultado.');}
  else lines.push('Não utilizou o simulador.');return lines.join('\n\n');
}
export async function fingerprintLead(lead){return sha256(JSON.stringify({...lead,startedAt:undefined,turnstileToken:undefined}));}
export function createHandler({fetchImpl=(...args)=>fetch(...args),now=()=>Date.now(),log=value=>console.warn(JSON.stringify(value))}={}) {
  const rates=new Map(),jobs=new Map();
  const record=(step,status)=>{try{log({step,status});}catch{/* Logging must not expose a raw exception or lose a submission. */}};
  const fail=(status,step,extra={})=>{record(step,status);return json(status,{ok:false,message:'Não foi possível enviar agora. Tente novamente ou fale pelo WhatsApp.'},extra);};
  function prune(map,ttl,max){for(const [key,row] of map)if(now()-row.at>ttl)map.delete(key);return map.size<max;}
  async function process(request,env) {
    const url=new URL(request.url);
    if(url.pathname.startsWith('/linha-de-frente')||url.pathname.startsWith('/balcao-digital'))return new Response(null,{status:301,headers:{location:'/'}});
    if(!url.pathname.startsWith('/api/'))return env.ASSETS.fetch(request);
    if(url.pathname==='/api/lead-config'&&request.method==='GET')return json(200,{turnstileEnabled:!!env.TURNSTILE_SECRET,siteKey:env.TURNSTILE_SECRET?String(env.TURNSTILE_SITE_KEY||''):''});
    if(url.pathname!=='/api/lead')return fail(404,'route');
    if(request.method!=='POST')return fail(405,'method',{allow:'POST'});
    if(request.headers.get('origin')!==url.origin)return fail(403,'origin');
    if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))return fail(415,'content_type');
    const ip=request.headers.get('cf-connecting-ip')||'unknown';
    if(!prune(rates,60000,2000)&&!rates.has(ip))return fail(429,'rate');
    const rate=rates.get(ip)||{at:now(),count:0};rate.count++;rates.set(ip,rate);
    if(rate.count>8)return fail(429,'rate',{'retry-after':'60'});
    let lead;try{lead=validateLead(await readBody(request),now());}catch(error){return fail(error.message==='large'?413:400,'validation');}
    if(!env.TWENTY_API_KEY||!env.CF_ACCESS_CLIENT_ID||!env.CF_ACCESS_CLIENT_SECRET)return fail(503,'configuration');
    const fingerprint=await fingerprintLead(lead);prune(jobs,600000,500);let job=jobs.get(lead.submissionId);
    if(job&&job.fingerprint!==fingerprint)return fail(409,'submission_changed');
    if(env.TURNSTILE_SECRET&&!job){
      if(!env.TURNSTILE_SITE_KEY||!lead.turnstileToken)return fail(400,'turnstile_missing');
      try{const response=await fetchImpl('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',body:new URLSearchParams({secret:env.TURNSTILE_SECRET,response:lead.turnstileToken,remoteip:ip}),signal:AbortSignal.timeout(8000)});const result=await response.json();if(!response.ok||result.success!==true||result.hostname!==url.hostname)return fail(400,'turnstile_denied');}catch{return fail(503,'turnstile_transport');}
    }
    if(!job){if(!prune(jobs,600000,500))return fail(503,'capacity');job={at:now(),fingerprint,person:null,note:null,target:null,promise:null,complete:false};jobs.set(lead.submissionId,job);}
    if(job.complete)return json(200,{ok:true,submissionId:lead.submissionId});
    if(!job.promise)job.promise=(async()=>{
      // Segredos colados no painel podem trazer espaço/quebra de linha (ou "Bearer "), o que invalida o cabeçalho.
      const secret=v=>String(v??'').trim(),apiKey=secret(env.TWENTY_API_KEY).replace(/^Bearer\s+/i,'');
      const headers={authorization:'Bearer '+apiKey,'CF-Access-Client-Id':secret(env.CF_ACCESS_CLIENT_ID),'CF-Access-Client-Secret':secret(env.CF_ACCESS_CLIENT_SECRET),'content-type':'application/json'};
      async function request(path,method,fields,step){
        // redirect manual: um 302 do Cloudflare Access fica registrado com o status, em vez de virar erro de transporte.
        let response;try{response=await fetchImpl(BASE+'/rest/'+path,{method,headers,...(fields&&{body:JSON.stringify(fields)}),redirect:'manual',signal:AbortSignal.timeout(8000)});}catch(error){record(step+'_'+String(error?.name||'erro').toLowerCase().replace(/[^a-z]/g,'').slice(0,40),0);throw Error('transport');}
        if(!response.ok&&response.status!==404)record(step,response.status);return response;
      }
      async function get(object,singular,id,step){
        const response=await request(`${object}/${id}?depth=0`,'GET',null,step+'_get');if(response.status===404)return null;if(!response.ok)throw Error('get');
        try{const data=await response.json(),row=data.data?.[singular];if(row?.id!==id)throw Error();return row;}catch{record(step+'_shape',response.status);throw Error('shape');}
      }
      async function ensure(object,singular,id,fields,step,matches=null){
        const key=singular.toLowerCase().replace('notetarget','noteTarget');
        const accept=row=>{if(matches&&!matches(row))throw new SubmissionConflict();return row.id;};
        const existing=await get(object,key,id,step);if(existing)return accept(existing);
        try{
          const response=await request(object,'POST',{id,...fields},step+'_post');if(!response.ok)throw Error('post');
          const data=await response.json(),row=data.data?.['create'+singular];if(row?.id!==id){record(step+'_shape',response.status);throw Error('shape');}
          if(!matches)return id;
        }catch{
          // Reconcile ambiguous/lost responses and concurrent creates. Never repeat a POST blindly.
        }
        // Read back protected records even after HTTP success: an ID alone proves no ownership/content.
        const recovered=await get(object,key,id,step);if(recovered)return accept(recovered);throw Error('create');
      }
      async function resolvePerson(){
        const canonical=await personId(lead.e164);const existing=await get('people','person',canonical,'person');
        if(existing){if(existing.phones?.primaryPhoneNumber&&phoneVariants(existing.phones.primaryPhoneNumber)?.e164!==lead.e164)throw Error('person_changed');return canonical;}
        const suffix=lead.phone.slice(-8).split('').join('%');let cursor;const seen=new Set();
        for(let page=0;page<3;page++){
          const query=new URLSearchParams({filter:'phones.primaryPhoneNumber[like]:%'+suffix+'%',limit:'50',depth:'0',order_by:'createdAt[AscNullsFirst]',...(cursor&&{starting_after:cursor})});
          const response=await request('people?'+query,'GET',null,'person_phone');if(!response.ok)throw Error('lookup');
          const data=await response.json(),rows=data.data?.people;if(!Array.isArray(rows)||typeof data.pageInfo?.hasNextPage!=='boolean'){record('person_phone_shape',response.status);throw Error('shape');}
          const match=rows.find(row=>UUID.test(row.id||'')&&(!row.phones?.primaryPhoneCountryCode||row.phones.primaryPhoneCountryCode==='BR')&&(!row.phones?.primaryPhoneCallingCode||['+55','55'].includes(row.phones.primaryPhoneCallingCode))&&phoneVariants(row.phones?.primaryPhoneNumber)?.e164===lead.e164);
          if(match)return match.id;if(!data.pageInfo.hasNextPage){const [firstName,...rest]=lead.name.split(/\s+/);return ensure('people','Person',canonical,{name:{firstName,lastName:rest.join(' ')},emails:{primaryEmail:lead.email},phones:{primaryPhoneNumber:lead.phone,primaryPhoneCallingCode:'+55',primaryPhoneCountryCode:'BR'},...CREATION_CONSENTS},'person');}
          cursor=data.pageInfo.endCursor;if(!cursor||seen.has(cursor))throw Error('lookup_incomplete');seen.add(cursor);
        }
        record('person_phone_incomplete',0);throw Error('lookup_incomplete');
      }
      // A unique note ID reserves the normalized payload atomically before any person lookup/write.
      // Use the existing markdown field; legacy notes without this binding fail closed, never overwritten.
      const markdown=noteBody(lead,url.origin)+'\n\nFingerprint SHA-256 (v1): '+fingerprint;
      job.note = await ensure('notes','Note',await stableId('note',lead.submissionId),{title:'Contato pelo site Nexus',bodyV2:{markdown}},'note',row=>row.bodyV2?.markdown===markdown);
      job.person ||= await resolvePerson();
      job.target = await ensure('noteTargets','NoteTarget',await stableId('target',lead.submissionId),{noteId:job.note,targetPersonId:job.person},'link',row=>row.noteId===job.note&&row.targetPersonId===job.person);
      job.complete=true;
    })();
    try{await job.promise;return json(201,{ok:true,submissionId:lead.submissionId});}catch(error){
      if(error instanceof SubmissionConflict){
        // A rejected candidate must not retain a local binding that blocks the durable owner's retry.
        if(jobs.get(lead.submissionId)===job)jobs.delete(lead.submissionId);
        return fail(409,'submission_changed');
      }
      return fail(502,'upstream');
    }finally{job.promise=null;}
  }
  return async(request,env)=>{try{return await process(request,env);}catch{return fail(500,'request');}};
}
const handler=createHandler();export default {fetch:handler};
