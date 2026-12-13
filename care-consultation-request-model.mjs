export const CONSULTATION_CONSENT='institution-consultation-20261214';
export function prefillConsultation(user,guardian){
 if(!user?.id)return {};
 const own=guardian?.userId===user.id?guardian:null;
 return {applicantName:user.name||'',guardianName:own?.name||'',phone:own?.phone||user.phone||'',region:[user.province,user.city].filter(Boolean).join(' ')};
}
export function consultationMail(body){return {subject:`[돌봄한눈] 상담 요청 · ${body.institutionName}`,from_name:'돌봄한눈 상담',name:body.applicantName,phone:body.phone,guardian_name:body.guardianName,region:body.region,elder_info:body.elderInfo,message:body.message||'별도 문의 내용 없음',topics:body.topics.join(', '),institution:body.institutionName,institution_id:body.institutionId,institution_type:body.institutionType,request_id:body.requestId,consent:body.consentVersion,botcheck:false};}
// Save first. A server-side claim prevents a second tab/retry sending the same email twice.
export async function submitConsultation(body,{api,sendMail,onSaved=()=>{}}){
 const saved=await api('/api/consultation-requests',{method:'POST',body});onSaved(saved);
 const proof={requestId:body.requestId,receiptToken:body.receiptToken};
 let claimed;
 try{claimed=await api('/api/consultation-requests/notification',{method:'POST',body:{...proof,action:'start'}});}catch{return {...saved,notificationStatus:'unknown'};}
 if(!claimed.sendAllowed)return claimed;
 let status='unknown';
 try{const result=await sendMail(consultationMail(body));status=result===true?'reported_sent':result===false?'failed':'unknown';}catch{status='unknown';}
 try{return await api('/api/consultation-requests/notification',{method:'POST',body:{...proof,action:'finish',status}});}catch{return {...saved,notificationStatus:status,notificationRecorded:false};}
}
