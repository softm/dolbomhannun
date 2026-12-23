/** SOFTM-LIST-COST START 날짜:20261118 : 목록에서 공식 수가 기준의 보수적인 월 부담을 즉시 비교하되 확인하지 않은 비급여를 합산하지 않음 */
(function (root) {
  'use strict';
  const institutionCosts=new Map(),records=new Map(),liveConditions=new Map();
  let foodModule;
  const assumptions = {
    facility: { grade: '3', burden: 'general', quantity: 30, facilityEligible: true },
    daycare: { grade: '3', burden: 'general', quantity: 22, daycareBand: '8-10' },
    'home-care': { grade: '3', burden: 'general', quantity: 22, minutes: 180 }
  };
  const conditions = {
    facility: '3등급 · 일반 20% · 30일',
    daycare: '3등급 · 일반 15% · 22일 · 하루 8~10시간',
    'home-care': '3등급 · 일반 15% · 월 22회 · 회당 180분'
  };
  const roundedThousand = value => Math.max(0, Math.round(Number(value || 0) / 1000) * 1000);
  const compactWon = value => {
    const rounded = roundedThousand(value), manwon = Math.floor(rounded / 10000), cheonwon = (rounded % 10000) / 1000;
    if (!manwon) return `${rounded.toLocaleString('ko-KR')}원`;
    return `${manwon}만${cheonwon ? `${cheonwon}천` : ''}원`;
  };
  const exactWon = value => `${Math.round(Number(value || 0)).toLocaleString('ko-KR')}원`;
  function amountLabel(calculated) {
    const low = compactWon(calculated.low.total), high = compactWon(calculated.high.total);
    return calculated.isRange && low !== high ? `${low}~${high}` : high;
  }
  function exactAmountLabel(calculated) {
    const low = exactWon(calculated.low.total), high = exactWon(calculated.high.total);
    return calculated.isRange && low !== high ? `${low}~${high}` : high;
  }
  /**
   * @param {string} service
   * @param {{t?: string}} [row]
   */
  function compositionParts(result, food = {}, manual = null) {
    if (!result?.low || !result?.high) return [];
    const parts = [{ key: 'benefit', label: '급여 본인부담', short: '급여', low: result.low.copay, high: result.high.copay }];
    if (result.low.excess > 0 || result.high.excess > 0) parts.push({ key: 'excess', label: '한도 초과액', short: '초과액', low: result.low.excess, high: result.high.excess });
    parts.push({ key: 'noncovered', label: manual !== null ? '입력한 비급여' : food.estimated ? '비급여 (추정)' : '비급여', short: food.estimated && manual === null ? '비급여 추정' : '비급여', low: manual !== null ? manual : food.low ?? food.total ?? null, high: manual !== null ? manual : food.high ?? food.total ?? null });
    return parts;
  }
  function build(service, row) {
    row = row || {};
    const base=assumptions[service], input=base?{...base,...root.CareGuestStorage?.readCost(),...liveConditions.get(service)}:null;
    if (!input || !root.CareCostEngine || !root.CareCostRates) return null;
    let facilityKind = 'nursing';
    if (service === 'facility') {
      const codes = String(row.t || '').split(',').filter(Boolean);
      facilityKind = root.CareCostEngine.resolveInstitutionContext({ service, serviceCodes: codes }).facilityKind;
    }
    if(['daycare','facility'].includes(service)&&!root.CareCostEngine.resolveInstitutionContext({service,serviceCodes:row.t||[]}).availableCodes.length)return null;
    const key=service+':'+row.i+':'+String(row.t||'');records.set(key,{service,row});
    const food=service==='home-care'?{total:0,items:[],complete:true,reason:'',excluded:'별도 이용비 확인 필요'}:foodModule?foodModule.foodCosts(institutionCosts.get(key),input.quantity,service):{total:null,items:[],complete:false,reason:'비급여 확인 중'};
    const calculated = root.CareCostEngine.calculate({ service, facilityKind, ...input, nonCovered: [] });
    if (!calculated.low || !calculated.high) return null;
    const manual=input.extras?.[row.i],hasManual=manual!==undefined&&manual!=='';if(hasManual){food.total=Number(manual);food.low=Number(manual);food.high=Number(manual);food.estimated=false;}const benefit=exactAmountLabel(calculated),extra=food.total??0;
    const total={...calculated,isRange:calculated.isRange||!!food.estimated,low:{...calculated.low,total:calculated.low.total+(food.low??extra)},high:{...calculated.high,total:calculated.high.total+(food.high??extra)}};
    return {
      calculation:root.CareCostEngine.calculationTable({result:calculated,food,quantity:input.quantity,conditions:`${input.grade}등급 · 본인부담 ${calculated.percent}% · 월 ${input.quantity}일`,low:total.low.total,high:total.high.total,manual:hasManual?Number(manual):null}),id:row.i,service,key,loaded:institutionCosts.has(key),
      label:food.estimated?'월 예상 비용':food.complete?'월 예상 총액':food.total!==null?'확인된 비용 소계':'급여 본인부담금',
      composition:compositionParts(calculated,food,hasManual?Number(manual):null),
      benefit,food,breakdown:foodModule?foodModule.foodDescription(food):food.reason,
      amount: amountLabel(total),
      exactAmount: exactAmountLabel(total),
      conditions: `${input.grade==='cognitive'?'인지지원등급':input.grade+'등급'} · 본인부담 ${calculated.percent}% · ${input.quantity}일${service==='daycare'?' · 하루 8~10시간':''}`,
      year: calculated.year,
      title: food.complete?'월 예상 총액':'월 이용비용 예시',
      note: food.complete?'공개 식비·간식비 포함 · 기타 이용비 별도':food.reason||'비급여 미확인',
      low: total.low.total,
      high: total.high.total,
      isRange: calculated.isRange
    };
  }
  function render(service, row) {
    const preview = build(service, row);
    if (!preview) return '';
    return `<section class="care-list-cost" aria-label="월 예상 본인부담금 약 ${preview.amount}"><strong>약 <b>${preview.amount}</b></strong></section>`;
  }
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function renderComposition(cost) {
    const parts = cost.composition;
    if (!parts?.length) return '';
    const known = parts.filter(part => part.low !== null && part.high !== null);
    if (known.some(part => !Number.isFinite(part.low) || !Number.isFinite(part.high) || part.low < 0 || part.high < part.low)) return '';
    const ceiling = known.reduce((sum, part) => sum + part.high, 0);
    const missing = parts.some(part => part.low === null || part.high === null);
    const ranged = known.some(part => part.high > part.low);
    const amount = part => part.low === null || part.high === null ? '미확인' : part.low === part.high ? exactWon(part.low) : `${exactWon(part.low)}~${exactWon(part.high)}`;
    const note = missing ? `비급여 ${cost.loaded ? '미확인' : '확인 중'} · 막대 미포함` : ranged ? '사선: 변동폭' : '';
    const description = parts.map(part => `${part.label} ${amount(part)}`).join(', ') + (missing ? '. 미확인 비급여는 막대에 포함되지 않습니다.' : ranged ? '. 사선은 각 항목의 금액 변동 범위입니다.' : '');
    const bands = ceiling > 0 ? known.flatMap(part => [{value:part.low,variation:false},{value:part.high-part.low,variation:true}].filter(band => band.value > 0).map(band => `<span class="care-cost-band care-cost-part--${esc(part.key)}" data-cost-part="${esc(part.key)}" data-cost-amount="${band.value}"${band.variation?' data-cost-variation':''} style="width:${(band.value/ceiling*100).toFixed(5)}%" aria-hidden="true"></span>`)).join('') : '';
    return `<div class="care-cost-composition" data-cost-composition><div class="care-cost-stack" role="img" aria-label="${esc(description)}">${bands}</div><ul class="care-cost-parts">${parts.map(part => `<li title="${esc(part.label+' '+amount(part))}"><span class="care-cost-part-label"><i class="care-cost-swatch care-cost-part--${esc(part.key)}" aria-hidden="true"></i><span class="care-cost-part-full">${esc(part.label)}</span><span class="care-cost-part-short">${esc(part.short)}</span></span><b class="care-cost-part-value">${esc(amount(part))}</b></li>`).join('')}</ul>${note?`<p class="care-cost-composition-note" data-cost-composition-state>${esc(note)}</p>`:''}</div>`;
  }
  function renderCell(cost){if(!cost)return '';return `<div class="care-decision-cell care-list-cost" data-cost-key="${esc(cost.key)}" ${cost.loaded?'data-cost-loaded="true"':''}><dt>${esc(cost.label)}</dt><dd><b>${String(cost.exactAmount||cost.amount).split(/\s*~\s*/).map(part=>`<span class="care-cost-amount-part">${esc(part)}</span>`).join('~<wbr>')}</b></dd>${renderComposition(cost)}<details class="care-cost-details"><summary>급여·비급여 내역</summary>${cost.calculation}</details></div>`}

  if(root.document){
   const observer=new IntersectionObserver(entries=>{for(const entry of entries){if(!entry.isIntersecting)continue;const node=entry.target;observer.unobserve(node);const info=records.get(node.dataset.costKey);if(!info)continue;
    void import('./care-meal-costs.mjs').then(async module=>{foodModule=module;const data=await module.loadFoodCosts(info.row.i,info.service,info.row.t);institutionCosts.set(node.dataset.costKey,data);if(node.isConnected)node.outerHTML=renderCell(build(info.service,info.row));}).catch(()=>{if(node.isConnected){node.dataset.costLoaded='true';const compositionState=node.querySelector('[data-cost-composition-state]');if(compositionState)compositionState.textContent='비급여 미확인 · 막대 미포함';const details=node.querySelector('details'),summary=details?.querySelector('summary');if(details)details.replaceChildren(...(summary?[summary]:[]),document.createTextNode('비급여 자료 연결 실패 · 급여만 표시'));}});
   }},{rootMargin:'100px'});
   const scan=()=>document.querySelectorAll('.care-list-cost[data-cost-key]:not([data-cost-loaded]):not([data-cost-observed])').forEach(node=>{node.dataset.costObserved='true';observer.observe(node)});
   const start=()=>{scan();new MutationObserver(scan).observe(document.body,{subtree:true,childList:true})};if(document.body)start();else document.addEventListener('DOMContentLoaded',start,{once:true});
   document.addEventListener('click',event=>{if(event.target.closest('.care-cost-details')&&!event.target.closest('[data-list-summary]'))event.stopPropagation()},true);
   root.addEventListener('care:cost-conditions',event=>{liveConditions.set(event.detail.type,event.detail.state);document.querySelectorAll('.care-list-cost[data-cost-key]').forEach(node=>{const info=records.get(node.dataset.costKey);if(info?.service===event.detail.type)node.outerHTML=renderCell(build(info.service,info.row));});});
   root.addEventListener('care:guest-cost',()=>document.querySelectorAll('.care-list-cost[data-cost-key]').forEach(node=>{const info=records.get(node.dataset.costKey);if(info)node.outerHTML=renderCell(build(info.service,info.row));}));
  }
  root.CareCostPreview = Object.freeze({ build, render,renderCell,compositionParts,renderComposition });
})(typeof window !== 'undefined' ? window : globalThis);
/** SOFTM-LIST-COST END */
