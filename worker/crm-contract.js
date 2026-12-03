// Contract confirmed in nexus-crm 2264b17: lib/crm.mjs phoneVariants/stableId,
// config/tenants/nexus-producao.json person consentimentoEmail/Whatsapp SELECTs.
export const CREATION_CONSENTS=Object.freeze({consentimentoEmail:'DESCONHECIDO',consentimentoWhatsapp:'DESCONHECIDO'});
export function phoneVariants(input) {
  if(typeof input!=='string'||!/^\+?[\d ()-]+$/.test(input))return null;
  const digits=input.replace(/\D/g,'');
  if(input.startsWith('+')&&!/^55\d{10,11}$/.test(digits))return null;
  const local=/^55\d{10,11}$/.test(digits)?digits.slice(2):digits;
  if(!/^[1-9]\d(?:[2-9]\d{7}|9\d{8})$/.test(local))return null;
  const subscriber=local.slice(2),national=/^[6-9]\d{7}$/.test(subscriber)?local.slice(0,2)+'9'+subscriber:local;
  return {national,e164:'+55'+national};
}
export async function sha256(value) {
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));
  return [...new Uint8Array(hash)].map(b=>b.toString(16).padStart(2,'0')).join('');
}
async function uuidWithSalt(salt,...parts) {
  const chars=(await sha256(JSON.stringify([salt,...parts]))).slice(0,32).split('');
  chars[12]='4';chars[16]='8';const s=chars.join('');
  return `${s.slice(0,8)}-${s.slice(8,12)}-${s.slice(12,16)}-${s.slice(16,20)}-${s.slice(20)}`;
}
export const stableId=(...parts)=>uuidWithSalt('nexus-lp-v11',...parts);
export const personId=e164=>uuidWithSalt('nexus-sdr-h1','person',e164);
