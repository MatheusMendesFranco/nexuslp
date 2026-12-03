import {timeoutSignal} from './form-utils.mjs';
export function createSubmissionController({fetchImpl=(...args)=>fetch(...args),confirmed=()=>{}}={}) {
  let pending=null,completed=null;
  return {submit(payload){
    if(completed)return Promise.resolve(completed);
    if(pending)return pending;
    pending=(async()=>{
      const response=await fetchImpl('/api/lead',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify(payload),signal:timeoutSignal(40000)});
      if(!response.ok)throw Error('send_failed');
      const result=await response.json();
      if(result.ok!==true||result.submissionId!==payload.submissionId)throw Error('send_failed');
      completed=result;
      try{confirmed(result.submissionId,payload.origin);}catch{/* Tracking never changes a completed submission. */}
      return result;
    })().finally(()=>{pending=null;});
    return pending;
  }};
}
