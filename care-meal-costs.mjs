import './care-cost-engine.js';
import {loadFacts,dateFact} from './care-service-facts.mjs';
import {monthlyFees} from './care-service-facts-model.mjs';
const cache=new Map();
const won=n=>`${Math.round(n).toLocaleString('ko-KR')}원`;
// Never infer snack charges from a low meal price, or add alternative tariffs together.
export function publicFoodCosts(rows,days){
 const items=[],missing=[],quantity=Number(days);
 if(!Number.isInteger(quantity)||quantity<1||quantity>31)return {total:null,items,complete:false,reason:'이용일수 확인 필요'};
 const groups={meal:[],snack:[]};
 for(const row of globalThis.CareCostEngine.normalizeNonCovered(rows)){
  const snack=/간식/.test(row.basis),meal=!snack&&(row.kind==='1'||/식비|식재료|식사/.test(row.basis));
  if(snack||meal)groups[snack?'snack':'meal'].push(row);
 }
 for(const [key,label] of [['meal','식비'],['snack','간식비']]){
  const list=groups[key];
  if(list.length!==1){missing.push(`${label} ${list.length?'복수 요금 확인 필요':'미공개'}`);continue}
  const row=list[0],basis=row.basis.replace(/\s/g,'');let count,unit;
  if(row.amount===null){missing.push(`${label} 금액 미확인`);continue}
  if(/(?:1개월|1월|월당|월정액|월[=:]|월$)/.test(basis)&&!/(?:1일|일당|\/일|1식|식당|1회|회당)/.test(basis)){count=1;unit='월'}
  else if(/1일|일당|\/일|일[=:]/.test(basis)){
   if(/1식|식당|1회|회당/.test(basis)){
    const match=basis.match(/(?:[xX×*]|하루|1일|일당)(\d+)(?:식|회)(?:\/일)?/)||basis.match(/(\d+)(?:식|회)\/일/);
    if(!match){missing.push(`${label} 하루 횟수 미확인`);continue}
    count=Number(match[1])*quantity;unit=key==='meal'?'식':'회';
   }else{count=quantity;unit='일'}
  }else if(row.amount===0){count=quantity;unit='일'}
  else{missing.push(`${label} 단위·횟수 미확인`);continue}
  if(!Number.isInteger(count)||count<1||count>quantity*10){missing.push(`${label} 횟수 확인 필요`);continue}
  items.push({label,amount:row.amount*count,unitAmount:row.amount,quantity:count,unit,date:row.updatedDate,basis:row.basis});
 }
 return {total:items.length?items.reduce((n,item)=>n+item.amount,0):null,items,complete:missing.length===0,reason:missing.join(' · '),source:'공단 공개 비급여',excluded:'상급침실료·이미용비·진료비·약제비 등 별도'};
}
export function foodCosts(data,days,service='daycare'){
 const confirmed=monthlyFees(data?.fact,Number(days));
 if(confirmed.total!==null){const v=data.fact.value;return {total:confirmed.total,complete:true,items:[{label:'식비',amount:v.mealPerDay*days,unitAmount:v.mealPerDay,quantity:Number(days),unit:'일'},{label:'간식비',amount:v.snackPerDay*days,unitAmount:v.snackPerDay,quantity:Number(days),unit:'일'},{label:'기타 비급여',amount:v.otherMonthly,unitAmount:v.otherMonthly,quantity:1,unit:'월'}],source:`기관 확인 ${dateFact(data.fact.confirmedAt)}`,reason:'',excluded:'진료비·약제비 등 별도'};}
 const cost=publicFoodCosts(data?.rows,days);
 if(!Number.isInteger(Number(days))||Number(days)<1||Number(days)>31)return cost;
 if(!['daycare','facility'].includes(service))return cost;
 const items=[...cost.items],meals=service==='facility'?3:2;
 for(const [label,low,high,quantity,unit] of [['식비',3000,5000,Number(days)*meals,'식'],['간식비',500,1500,Number(days),'일']]){
  if(items.some(item=>item.label===label))continue;
  items.push({label,amount:(low+high)/2*quantity,low:low*quantity,high:high*quantity,unitAmount:(low+high)/2,quantity,unit,estimated:true});
 }
 const estimated=items.some(item=>item.estimated),total=items.reduce((sum,item)=>sum+item.amount,0);
 return {...cost,source:estimated?(cost.items.length?'공개금액 + 서비스 예산 가정':'서비스 예산 가정 · 공단 고시금액 아님'):cost.source,items,total,low:items.reduce((sum,item)=>sum+(item.low??item.amount),0),high:items.reduce((sum,item)=>sum+(item.high??item.amount),0),estimated,reason:estimated?'미공개 항목은 예산용 가정 · 기관 확정요금 아님':'',programNote:'기본 프로그램 급여 포함 가정 · 별도 프로그램비 미가산'};
}
export function foodDescription(cost){return [...cost.items.map(item=>`${item.label}${item.estimated?' [추정]':''} ${item.estimated?won(item.low)+'~'+won(item.high):won(item.amount)} (${item.estimated?won(item.low/item.quantity)+'~'+won(item.high/item.quantity):won(item.unitAmount)} × ${item.quantity}${item.unit}${item.date?' · 수정 '+item.date:''})`),cost.reason,cost.programNote,cost.source,cost.excluded].filter(Boolean).join(' · ')}
export function loadFoodCosts(id,service,serviceCodes){
 const ctx=globalThis.CareCostEngine.resolveInstitutionContext({service,serviceCodes:serviceCodes||[]});
 if(!['daycare','facility'].includes(service)||!ctx.serviceCode)return Promise.resolve({rows:[]});
 const key=`${id}:${ctx.serviceCode}`;if(cache.has(key))return cache.get(key);
 const task=Promise.all([globalThis.NhisStaticData?.detail(id,ctx.serviceCode).catch(()=>null),service==='daycare'?loadFacts(id):null]).then(([response,facts])=>({rows:response?.detail?.sections?.nonCovered||response?.document?.serviceDetails?.[ctx.serviceCode]?.sections?.nonCovered||[],fact:facts?.facts?.fees}));cache.set(key,task);return task;
}
