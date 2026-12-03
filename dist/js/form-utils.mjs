export function uuid(source=globalThis.crypto) {
 if(source.randomUUID)return source.randomUUID();
 const bytes=source.getRandomValues(new Uint8Array(16));bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
 const h=[...bytes].map(b=>b.toString(16).padStart(2,'0')).join('');return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`;
}
export const timeoutSignal=milliseconds=>globalThis.AbortSignal?.timeout?.(milliseconds);
export function maskPhone(value){let d=value.replace(/\D/g,'');if(/^55\d{10,11}$/.test(d))d=d.slice(2);d=d.slice(0,11);if(!d)return '';if(d.length<=2)return '('+d;const rest=d.slice(2);return '('+d.slice(0,2)+') '+(rest.length>4?rest.slice(0,-4)+'-'+rest.slice(-4):rest);}
export function formClock(previous,now=Date.now()){return previous!=null&&now-previous<=86400000?previous:now;}
// Preserve an unchanged retry; changed business content gets a fresh immutable submission.
export function attempt(state,payload,newId=uuid){const signature=JSON.stringify([payload.name,payload.email,payload.phone,payload.origin,payload.page,payload.simulation,payload.attribution]);return {id:state?.signature===signature?state.id:newId(),signature};}
