import {api,currentSession} from './care-member-api.mjs';
// Local consultation uses the loopback-only guest gateway. Member authentication is unchanged.
export async function consultationApi(path,options={}){
 if(currentSession()?.user||!['localhost','127.0.0.1'].includes(globalThis.location?.hostname)||!path.startsWith('/api/consultation-requests'))return api(path,options);
 let response;
 try{response=await fetch(path,{method:options.method||'POST',headers:{'Content-Type':'application/json'},credentials:'omit',cache:'no-store',body:JSON.stringify(options.body),signal:AbortSignal.timeout(25000)});}catch{throw new Error('로컬 상담 연결을 확인해 주세요. npm run serve로 실행하면 운영 접수가 연결됩니다.');}
 const result=await response.json().catch(()=>null);
 if(!response.ok){const error=new Error(result?.error?.message||'로컬 상담 연결이 준비되지 않았습니다. npm run serve로 실행해 주세요.');error.status=response.status;throw error;}
 return result.data;
}
