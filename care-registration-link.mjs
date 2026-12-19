import {TYPES} from './care-workspace.mjs';
import {escapeHtml as esc} from './care-photos-common.js';
export function registrationDetailUrl(row){
 if(!TYPES.includes(row.institution_type))return '';
 let id=String(row.institution_id||'');
 if(row.source==='nhis'){if(!/^\d{11}$/.test(id))return '';}
 else if(row.source==='hira'&&id.startsWith('hira:')){try{id=new TextDecoder().decode(Uint8Array.from(atob(id.slice(5).replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0)));}catch{return '';}}
 else return '';
 return id?'care-facility.html?'+new URLSearchParams({type:row.institution_type,id}):'';
}
export function registrationNameLink(row){
 const url=registrationDetailUrl(row),name=esc(row.institution_name);
 return url?`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer" title="기관 상세보기 (새 창)">${name} ↗</a>`:name;
}
