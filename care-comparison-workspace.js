/** SOFTM-GUIDED-COMPARE START 날짜:20261119 : 여러 후보는 보관하되 실제 선택은 세 곳에 집중하고 지도와 맞춤분석이 같은 공개정보 해석을 사용 */
(function (root) {
    'use strict';

    const escape = value => String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
    const numeric = value => value === null || value === undefined || value === '' || !Number.isFinite(Number(value)) ? null : Number(value);
    const institutionTypes = new Set(['facility', 'daycare', 'short-stay', 'dementia']);
    const staffTypes = new Set(['facility', 'daycare', 'home-care', 'home-nursing', 'home-bath', 'short-stay', 'dementia']);

    function createSelection(storage, type, maximum = 3) {
        const key = `careCompareActive:v1:${type}`;
        let ids = [];
        try {
            const saved = JSON.parse(storage?.getItem(key) || '[]');
            if (Array.isArray(saved)) ids = [...new Set(saved.map(String))].slice(0, maximum);
        } catch {}
        const save = () => { try { storage?.setItem(key, JSON.stringify(ids)); } catch {} };
        const availableIds = values => [...new Set(values.map(value => String(value?.i ?? value)).filter(Boolean))];
        return {
            ids: () => [...ids],
            sync(values, fill = true) {
                const available = availableIds(values), allowed = new Set(available);
                ids = ids.filter(id => allowed.has(id)).slice(0, maximum);
                if (fill) for (const id of available) if (ids.length < maximum && !ids.includes(id)) ids.push(id);
                save();
                return [...ids];
            },
            toggle(value, values) {
                const id = String(value), available = new Set(availableIds(values));
                if (!available.has(id)) return { changed: false, reason: 'missing', ids: [...ids] };
                if (ids.includes(id)) {
                    ids = ids.filter(item => item !== id); save();
                    return { changed: true, ids: [...ids] };
                }
                if (ids.length >= maximum) return { changed: false, reason: 'limit', ids: [...ids] };
                ids = [...ids, id]; save();
                return { changed: true, ids: [...ids] };
            },
            clear() { ids = []; save(); }
        };
    }

    function evaluation(row, type, source) {
        if (type === 'nursing-hospital' || source === 'hira') return { value: '심평원 개설현황', note: '장기요양기관 평가와 다른 자료', tone: 'neutral' };
        const grade = row.g || row.ev?.grade, year = row.ey || row.ev?.year;
        if (/^[A-E]$/.test(grade || '')) return { value: `${grade}등급`, note: year ? `${year}년 기관 평가` : '평가연도 미확인', tone: 'confirmed' };
        if (grade === 'N') return { value: '신설·미평가', note: '낮은 평가를 뜻하지 않음', tone: 'neutral' };
        return { value: '미확인', note: '낮은 평가를 뜻하지 않음', tone: 'unknown' };
    }

    function metricsFor(type, source = 'nhis') {
        const metrics = [{ key: 'distance', label: '기준지 거리', help: '직선거리' }];
        if (type !== 'nursing-hospital' && source !== 'hira') metrics.push({ key: 'evaluation', label: '공공 평가', help: '평가연도 함께 확인' });
        if (institutionTypes.has(type)) metrics.push({ key: 'capacity', label: '공개 정원', help: '시설 수용 규모' }); // SOFTM-CAPACITY-NOTE 날짜:20261205 : 부정형 남은자리 안내 대신 정원이 뜻하는 시설 규모를 설명
        if (institutionTypes.has(type)) metrics.push({key:'staffRatio',label:'돌봄인력',help:'이용 현원·등록 인력 기준'});
        if (staffTypes.has(type)) metrics.push({ key: 'nursing', label: '간호 인력', help: '공개 인력 현황' }, { key: 'caregiver', label: '요양보호사', help: '공개 인력 현황' });
        metrics.push({ key: 'designated', label: type === 'nursing-hospital' ? '개설일' : '지정·개설일', help: '공개자료 기준' });
        if (type === 'welfare-equipment') metrics.push({ key: 'availability', label: '품목·배송', help: '재고와 배송지역' });
        else if (type === 'nursing-hospital') metrics.push({ key: 'availability', label: '입원 가능 여부', help: '병실·진료 확인' });
        // SOFTM-COMPARE-CLEAN 날짜:20261210 : 모든 기관에 같은 확인 문구를 반복하는 이용 가능 여부 행 제거
        metrics.unshift({ key: 'cost', label: '월 예상 본인부담금', help: '이용 조건에 따른 비용 예측' });
        return metrics;
    }

    function metricValue(row, metric, options = {}) {
        const { type, source } = options;
        if (metric.key === 'distance') {
            const distance = numeric(row._distance);
            return distance === null ? { value: '미확인', note: '기준 위치 필요', tone: 'unknown' } : { value: `${distance.toFixed(1)}km`, note: '실제 이동시간 별도 확인', tone: 'confirmed' };
        }
        if (metric.key === 'streak') return {value:root.CareFiveA.streakLabel(row)||'—',note:root.CareFiveA.streak(row)?row.regularAYears.join(', '):'연속 이력 미확인',tone:'neutral'};
        if (metric.key === 'fiveA') return { value: root.CareFiveA.label(row) || '—', note: root.CareFiveA.count(row) ? '공단 2009~2023년' : '이력 미확인', tone: 'neutral' };
        if (metric.key === 'evaluation') return evaluation(row, type, source);
        // SOFTM-COMPARE-DETAIL 날짜:20261210 : 공단 원점수와 확인된 특성만 비교에 사용
        if(metric.key.startsWith('domain:')){const item=root.CareDecisionSummary?.evaluationDomainItems(row.ev||{}).find(item=>item.label===metric.key.slice(7));return item?{value:`${item.value}점`,note:'공단 영역별 평가',tone:'confirmed'}:{value:'미확인',note:'',tone:'unknown'};}
        if(metric.key==='traits'){const items=root.CareFacilityBadges?.characteristics(row,type)||[];return {value:items.map(item=>item.label).join(' · ')||'미확인',note:'공개자료 기준',tone:items.length?'confirmed':'unknown'};}
        if(metric.key==='staffRatio')return {value:'확인 중',note:'',tone:'unknown'};
        if(['current','benefits','vacancy'].includes(metric.key))return {value:'확인 중',note:'공개 정원·현원 기준',tone:'unknown'};
        if (metric.key === 'capacity') {
            const capacity = numeric(row.z);
            return capacity !== null && capacity > 0 ? { value: `${capacity}명`, note: String(row.t).includes(',')?'선택 유형 공개 정원':'시설 수용 규모', tone: 'confirmed' } : { value: '미확인', note: '기관에 확인', tone: 'unknown' }; // SOFTM-CAPACITY-NOTE 날짜:20261205 : 정원 카드의 반복 경고를 실제 지표 의미로 교체
        }
        if (metric.key === 'nursing') {
            if (row.staffMissing) return { value: '일부 미확인', note: '기관에 현재 배치 확인', tone: 'unknown' };
            const registered = numeric(row.rn), assistant = numeric(row.na);
            if (registered === null && assistant === null) return { value: '미확인', note: '기관에 현재 배치 확인', tone: 'unknown' }; // SOFTM-STAFF-UNKNOWN 날짜:20261120 : 간호 인력 두 항목이 모두 비어 있을 때 0명으로 추정하지 않음
            const count = (registered || 0) + (assistant || 0);
            return { value: `${count}명`, note: '공개 인력 현황', tone: 'confirmed' };
        }
        if (metric.key === 'caregiver') {
            if (row.staffMissing) return { value: '일부 미확인', note: '기관에 현재 배치 확인', tone: 'unknown' };
            const count = numeric(row.cw);
            return count === null ? { value: '미확인', note: '기관에 현재 배치 확인', tone: 'unknown' } : { value: `${count}명`, note: '공개 인력 현황', tone: 'confirmed' };
        }
        if (metric.key === 'designated') return row.d ? { value: String(row.d), note: '공개자료 표시일', tone: 'confirmed' } : { value: '미확인', note: '기관에 확인', tone: 'unknown' };
        if (metric.key === 'availability') return { value: '기관 확인 필요', note: type === 'welfare-equipment' ? '재고·배송은 실시간 정보 아님' : '공개 정원은 남은자리가 아님', tone: 'verify' };
        if (metric.key === 'cost') return { value: '계산 조건 확인', note: '장기요양등급·이용량에 따른 예상액', tone: 'verify' }; // SOFTM-PERSONAL-COST 날짜:20261121 : 등급을 임의 추정하지 않고 공통 계산 조건 입력으로 안내
        return { value: '미확인', note: '', tone: 'unknown' };
    }

    function render(options = {}) {
        const allRows = Array.isArray(options.allRows) ? options.allRows : [], active = new Set((options.activeIds || []).map(String));
        const rows = (Array.isArray(options.rows) ? options.rows : []).slice(0, 3), count = Math.max(rows.length, 1);
        const type = options.type || 'daycare', source = options.source || (type === 'nursing-hospital' ? 'hira' : 'nhis');
        /** SOFTM-DETAIL-COMMON-SUMMARY START 날짜:20261204 : 독립 상세 상단으로 옮긴 핵심 지표가 정보 본문에서 반복되지 않도록 호출 화면이 제외 항목을 지정 */
        const omittedMetrics = new Set(Array.isArray(options.omitMetrics) ? options.omitMetrics : []);
        const metrics = metricsFor(type, source).filter(metric => !omittedMetrics.has(metric.key)), selectedCriteria = Array.isArray(options.selectedCriteria) ? options.selectedCriteria.filter(Boolean) : [];
        /** SOFTM-DETAIL-COMMON-SUMMARY END */
        if(options.single!==true&&!omittedMetrics.has('vacancy')&&institutionTypes.has(type))metrics.push(
            {key:'current',label:'현원',help:'공단 수집일 기준'},
            {key:'vacancy',label:'남은자리',help:'공개 정원 − 현원 · 실제 이용은 기관 확인'},
            {key:'benefits',label:'급여별 정원·현원',help:'선택 유형 기준'});
        if (source === 'nhis' && !options.single && rows.some(row => root.CareFiveA?.count(row))) {
            metrics.splice(1, 0, {key:'fiveA', label:'누적 A등급', help:'해당 급여 · 5회 이상'});
        }
        if (source === 'nhis' && !options.single && rows.some(row => root.CareFiveA?.streak(row))) {
            metrics.splice(1,0,{key:'streak',label:'연속 A등급',help:'최근 정기평가 기준'});
        }
        const domains=[...new Set(rows.flatMap(row=>(root.CareDecisionSummary?.evaluationDomainItems(row.ev||{})||[]).map(item=>item.label)))];
        if(options.single!==true)domains.forEach(label=>metrics.push({key:`domain:${label}`,label,help:'공단 영역별 평가'}));
        if(options.single!==true&&!omittedMetrics.has('traits')&&rows.some(row=>root.CareFacilityBadges?.characteristics(row,type)?.length))metrics.push({key:'traits',label:'특성',help:'공개자료 기준'});
        const policy = root.CareCompareEvidence?.build?.(rows, { source, sourceDate: options.sourceDate });
        const picker = allRows.length ? `<section class="care-compare-picker" aria-labelledby="careComparePickerTitle"><div><strong id="careComparePickerTitle">비교할 시설 선택</strong><span>${allRows.length}곳 보관 · 최대 3곳 비교</span></div><div class="care-compare-picker-list">${allRows.map(row => `<button type="button" data-comparison-select="${escape(row.i)}" aria-pressed="${active.has(String(row.i))}">${escape(row.n)}</button>`).join('')}</div></section>` : '';
        const minimumRows = options.single === true || options.allowSingle === true ? 1 : 2; // SOFTM-MEMBERS 날짜:20261120 : 단일 기관 상세에서도 공개 지표를 동일하게 표시
        const empty = rows.length < minimumRows ? `<div class="care-compare-empty" role="status"><strong>시설을 2곳 이상 선택해 주세요.</strong><p>보관한 후보는 그대로 두고 한 번에 최대 3곳을 비교할 수 있습니다.</p></div>` : '';
        const heads = rows.length >= minimumRows ? `<div class="care-compare-matrix care-compare-head-row" style="--care-compare-count:${count}" role="row"><div class="care-compare-label" role="columnheader">비교 지표</div>${rows.map((row, index) => `<article class="care-compare-facility" role="columnheader"><span>${index + 1}</span><h3>${escape(row.n)}</h3><p>${escape(row.a || '주소 미확인')}</p>${options.single === true ? '' : `<button type="button" data-comparison-detail="${escape(row.i)}">상세 보기</button>`}</article>`).join('')}</div>` : ''; // SOFTM-INDEPENDENT-DETAIL 날짜:20261122 : 독립 상세화면 안에서 다시 지도 상세로 빠지는 중복 버튼을 제거
        // SOFTM-KEY 날짜:20261121 : 같은 순서의 최신 운영정보를 지도·맞춤·단독 상세 비교표에서 공유
        const serviceRows=''; // SOFTM-COMPARE-CLEAN 날짜:20261210 : 미확인 운영정보는 상세·상담에서 확인하고 비교표의 반복 행 제거
        /** SOFTM-COMPARE-CORE-FIRST START 날짜:20261122 : 기관 선택 직후 거리·평가·정원·인력을 먼저 읽고 운영정보·비용은 뒤에서 확인 */
        // SOFTM-COMPARE-BEST 날짜:20261210 : 같은 평가연도·평가기준의 점수와 확인된 직선거리만 강조
        const isBest=(row,metric)=>{
            if(rows.length<2)return false;
            let values;
            if(metric.key==='distance')values=rows.map(item=>numeric(item._distance));
            else if(metric.key==='evaluation'&&policy?.canRankEvaluation)values=rows.map(item=>({A:5,B:4,C:3,D:2,E:1}[item.g||item.ev?.grade]??null));
            else if(metric.key.startsWith('domain:')&&source==='nhis'&&new Set(rows.map(item=>item.ev?.criteriaVersion||'legacy')).size===1)values=rows.map(item=>numeric(root.CareDecisionSummary?.evaluationDomainItems(item.ev||{}).find(value=>value.label===metric.key.slice(7))?.value));
            else return false;
            if(values.some(value=>value===null)||new Set(values).size<2)return false;
            return values[rows.indexOf(row)]===(metric.key==='distance'?Math.min(...values):Math.max(...values));
        };
        const metricRow = metric => `<div class="care-compare-matrix care-compare-metric-row" data-compare-metric="${escape(metric.key)}" style="--care-compare-count:${count}" role="row"><div class="care-compare-label" role="rowheader"><strong>${escape(metric.label)}</strong><span>${escape(metric.help)}</span></div>${rows.map((row, index) => { const value = metricValue(row, metric, { type, source }); return `<div class="care-compare-value${isBest(row,metric)?' is-best':''}" ${metric.key === 'cost' ? `data-cost-index="${index}"` : ''} data-tone="${value.tone}" role="cell"><strong ${metric.key==='evaluation'?`class="care-compare-grade" data-grade="${/^[A-E]$/.test(row.g||row.ev?.grade)?row.g||row.ev.grade:'U'}"`:''}>${escape(value.value)}</strong><span>${escape(value.note)}</span></div>`; }).join('')}</div>`;
        const primaryKeys = new Set(['distance', 'evaluation', 'streak', 'fiveA', 'capacity', 'current', 'vacancy', 'benefits', 'staffRatio', 'nursing', 'caregiver', 'designated']);
        const primaryRows = rows.length >= minimumRows ? metrics.filter(metric => primaryKeys.has(metric.key)).map(metricRow).join('') : '';
        const followupRows = rows.length >= minimumRows ? metrics.filter(metric => !primaryKeys.has(metric.key)).map(metricRow).join('') : '';
        const body = `${primaryRows}${serviceRows}${followupRows}`;
        /** SOFTM-COMPARE-CORE-FIRST END */
        const evidence = policy ? root.CareCompareEvidence.render(policy) : `<p>자료 출처와 기준일을 함께 확인하세요.</p>`;
        return `<section class="care-compare-workspace" data-single="${options.single===true}" aria-label="선택 시설 비교">${picker}<div class="care-compare-layout"><div class="care-compare-main" role="table">${empty}${heads}${body}</div></div></section>`;
    }

    /** SOFTM-PERSONAL-COST START 날짜:20261121 : 기존 지도·맞춤·회원 비교표가 같은 계산 모듈을 사용 */
    function renderFull(options={}) {
        const rows=options.rows||[], type=options.type||'daycare';
        const columns=[['name','기관명'],['type','기관유형'],['region','지역'],['grade','기관 평가'],['score','공단 총점'],['year','평가연도'],['confidence','공개 평가 확인'],['capacity','정원'],['social','사회복지사'],['nursing','간호인력'],['rehab','재활인력'],['caregiver','요양보호사'],['distance','기준지 거리'],['date','지정·개설일'],['address','주소'],['id','기관기호']].filter(([key])=>!(type==='welfare-equipment'&&['capacity','social','nursing','rehab','caregiver'].includes(key))&&!(type==='nursing-hospital'&&['grade','score','year','confidence'].includes(key)));
        if (type !== 'nursing-hospital' && rows.some(row => root.CareFiveA?.count(row))) columns.splice(4, 0, ['fiveA','누적 A (2009~2023)']);
        if (type !== 'nursing-hospital' && rows.some(row => root.CareFiveA?.streak(row))) columns.splice(4,0,['streak','정기평가 연속 A']);
        const value=(row,key)=>{
            if(key==='streak') return root.CareFiveA.streakLabel(row)||'—';
            if (key === 'fiveA') return root.CareFiveA.label(row) || '—';
            const grade=row.g||row.ev?.grade,year=row.ey||row.ev?.year,score=numeric(row.es??row.ev?.score);
            const staff=['social','nursing','rehab','caregiver'];if(staff.includes(key)&&row.staffMissing)return '일부 미확인';
            const values={name:row.n,type:row.tn||options.typeLabel||({'daycare':'주야간보호','facility':'요양원','home-care':'방문요양','home-nursing':'방문간호','home-bath':'방문목욕','short-stay':'단기보호','dementia':'치매전담형','welfare-equipment':'복지용구','nursing-hospital':'요양병원'}[type]||type),region:[row.p,row.c].filter(Boolean).join(' '),grade:grade?grade+'등급':'미확인',score:score===null?'—':score.toFixed(2),year:year?year+'년':'—',confidence:grade?'평가 확인':row.d&&row.d>='2023-06-10'?'신설·미평가':'평가 미확인',capacity:row.z==null?'—':row.z+'명',social:(Number(row.s)||0)+'명',nursing:((Number(row.rn)||0)+(Number(row.na)||0))+'명',rehab:((Number(row.pt)||0)+(Number(row.ot)||0))+'명',caregiver:(Number(row.cw)||0)+'명',distance:Number.isFinite(row._distance)?row._distance.toFixed(1)+'km':'—',date:row.d,address:row.a,id:row.i};return values[key]??'—';
        };
        return rows.length<2?'':`<details class="care-full-compare" open><summary>전체비교표</summary><div class="care-full-compare-scroll"><table class="compare-table"><thead><tr>${columns.map(([,label])=>`<th scope="col">${escape(label)}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${columns.map(([key])=>`<td>${escape(value(row,key))}${key==='capacity'&&institutionTypes.has(type)?'<small data-benefit-summary></small>':''}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`;
    }
    function highlightMetrics(workspace){
        if(!workspace||workspace.dataset.single==='true')return;
        for(const row of workspace.querySelectorAll('[data-compare-metric]')){
            const key=row.dataset.compareMetric,cells=[...row.querySelectorAll('.care-compare-value')];
            if(key.startsWith('domain:'))continue; // Domain criteria compatibility is checked by render().
            const direction=['distance','cost','designated'].includes(key)?'min':'max';
            const supported=['distance','cost','designated','evaluation','capacity','nursing','caregiver','vacancy'].includes(key);
            const values=cells.map(cell=>{
                const text=cell.querySelector('strong')?.textContent.trim()||'';
                if(!supported||/미확인|확인 중|계산|필요/.test(text))return null;
                if(key==='evaluation')return ({A:5,B:4,C:3,D:2,E:1})[text.match(/^([A-E])등급$/)?.[1]]??null;
                if(key==='designated')return /^\d{4}-\d{2}-\d{2}$/.test(text)?numeric(Date.parse(text)):null;
                const match=text.replace(/,/g,'').match(/^(?:약\s*)?(\d+(?:\.\d+)?)\s*(km|명|원|만원)$/);
                return match?Number(match[1])*(match[2]==='만원'?10000:1):null;
            });
            const known=values.filter(value=>value!==null),target=direction==='min'?Math.min(...known):Math.max(...known);
            const label=key==='evaluation'?'표시된 평가등급 중 최고 등급 · 평가연도 함께 확인':key==='designated'?'가장 이른 지정·개설일':direction==='min'?'확인된 값 중 최솟값':'확인된 값 중 최댓값';
            cells.forEach((cell,index)=>{const active=known.length>=2&&new Set(known).size>1&&values[index]!==null&&values[index]===target;cell.classList.toggle('is-best',active);if(active)cell.title=label;else cell.removeAttribute('title');});
        }
    }
    function highlightFullTables(host, options={}) {
        const labels={'기관 평가':'evaluation','공단 총점':'score','정원':'capacity','사회복지사':'staff','간호인력':'staff','간호 인력':'staff','재활인력':'staff','요양보호사':'staff','기준지 거리':'distance','지정·개설일':'designated'};
        const rows=options.rows||[];
        const comparableScores=rows.length>=2&&rows.every(row=>row.ey||row.ev?.year)&&new Set(rows.map(row=>String(row.ey||row.ev?.year))).size===1&&new Set(rows.map(row=>row.ev?.criteriaVersion||'legacy')).size===1;
        for(const table of host.querySelectorAll('.care-full-compare table,.analysis-full-data table')) {
            [...table.querySelectorAll('thead th')].forEach((heading,index)=>{
                const key=labels[heading.textContent.replace(/[▲▼]/g,'').trim()];
                const cells=[...table.querySelectorAll('tbody tr')].map(row=>row.children[index]).filter(Boolean);
                const values=cells.map(cell=>{
                    const text=cell.textContent.trim();
                    if(!key||/미확인|확인 중/.test(text)||key==='score'&&!comparableScores)return null;
                    if(key==='evaluation')return ({A:5,B:4,C:3,D:2,E:1})[text.match(/^([A-E])(?:등급|\s|$)/)?.[1]]??null;
                    if(key==='designated')return /^\d{4}-\d{2}-\d{2}$/.test(text)?numeric(Date.parse(text)):null;
                    return numeric(text.replace(/,/g,'').match(/^(\d+(?:\.\d+)?)/)?.[1]);
                });
                const known=values.filter(value=>value!==null),minimum=['distance','designated'].includes(key);
                const target=minimum?Math.min(...known):Math.max(...known);
                cells.forEach((cell,i)=>{
                    const active=known.length>=2&&new Set(known).size>1&&values[i]!==null&&values[i]===target;
                    cell.classList.toggle('is-best',active);
                    if(active)cell.title=key==='evaluation'?'표시된 평가등급 중 최고 등급 · 평가연도 함께 확인':key==='designated'?'가장 이른 지정·개설일':minimum?'확인된 값 중 최솟값':'확인된 값 중 최댓값';
                    else cell.removeAttribute('title');
                });
            });
        }
    }
    /** SOFTM-COMPARE-TOOLBAR START 날짜:20261213 : 비교 중 필요한 행동을 한 고정 영역에 모으고 기존 선택·공유 흐름 유지 */
    function mountToolbar(workspace, host, options, report) {
        const toolbar = document.createElement('div');
        toolbar.className = 'care-compare-sticky-tools';
        toolbar.setAttribute('role', 'region');
        toolbar.setAttribute('aria-label', '비교표 도구');
        const actions = document.createElement('div');
        actions.className = 'care-compare-sticky-tools-actions';
        const icon = path => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;
        const definitions = [
            ['edit', '후보 편집', '후보 추가·교체', '<path d="M4 7h16M4 17h16M8 4v6M16 14v6"/>', '[data-analysis-go="candidates"]', '.hc-actions a[href="care-saved.html"]'],
            ['share', '가족 공유', '가족에게 비교 공유', '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m9 10 6-4m-6 8 6 4"/>', '[data-analysis-family-share]', '#shareComparison'],
            ['prepare', '상담 준비', '상담 질문 준비', '<path d="M8 5H5v16h14V5h-3M9 3h6v4H9zM8 12h8M8 16h5"/>', '[data-analysis-go="prepare"]', '#prepareRecords']
        ];
        const oldActions = host.querySelector('.analysis-compare-actions');
        const oldCard = host.querySelector('#shareComparison')?.closest('.hc-card');
        for (const [action, label, description, path, analysisSelector, pageSelector] of definitions) {
            let button = oldActions?.querySelector(analysisSelector) || host.querySelector(pageSelector);
            if (!button) {
                button = document.createElement('button');
                button.type = 'button';
                button.onclick = async () => {
                    if (action === 'edit') {
                        const saved = host.closest('.compare-dialog')?.querySelector('[data-stitch-saved]');
                        if (saved) saved.click();
                        else location.href = `care-saved.html?type=${encodeURIComponent(options.type || 'daycare')}`;
                        return;
                    }
                    button.disabled = true;
                    try {
                        const { prepareConsultations } = await import('./care-workspace.mjs');
                        prepareConsultations(options.type, options.rows, { sourceDate: options.sourceDate });
                        location.href = action === 'share'
                            ? `care-share.html?${new URLSearchParams({ manage: '1', type: options.type, ids: options.rows.map(row => row.i).join(',') })}`
                            : 'care-records.html';
                    } catch {
                        status.textContent = '연결하지 못했습니다. 잠시 후 다시 시도해 주세요.';
                        button.disabled = false;
                    }
                };
            }
            button.dataset.compareAction = action;
            button.title = description;
            button.setAttribute('aria-label', description);
            button.innerHTML = icon(path) + `<span>${label}</span>`;
            if (action !== 'edit' && !options.rows.length) button.disabled = true;
            actions.append(button);
        }
        report.innerHTML = icon('<path d="M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h7"/>') + '<span>보고서</span>';
        actions.append(report);
        const title = document.createElement('strong');
        title.className = 'care-compare-sticky-tools-title';
        title.textContent = '비교 지표';
        const status = document.createElement('span');
        status.className = 'care-compare-sticky-tools-status';
        status.setAttribute('role', 'status');
        const caption = document.createElement('div');
        caption.className = 'care-compare-sticky-caption';
        caption.append(title);
        const modal = host.closest('.compare-dialog');
        if (modal) {
            const close = modal.querySelector('#compareClose');
            if (close) modal.querySelector('.compare-head').append(close);
            const extras = document.createElement('div');
            extras.className = 'care-compare-secondary-actions';
            for (const [selector, label, description, path] of [
                ['[data-photo-compare]', '사진', '기관 사진 비교', '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="m3 17 6-6 4 4 3-3 5 5"/>'],
                ['#compareExcel', '엑셀', '비교표 엑셀 다운로드', '<path d="M12 3v12m-4-4 4 4 4-4M4 16v5h16v-5"/>']
            ]) {
                const original = modal.querySelector(selector);
                if (!original) continue;
                const button = document.createElement('button');
                button.type = 'button';
                button.title = description;
                button.setAttribute('aria-label', description);
                button.innerHTML = icon(path) + `<span>${label}</span>`;
                button.disabled = selector === '#compareExcel' && options.rows.length < 2;
                button.onclick = () => original.click();
                extras.append(button);
            }
            caption.append(extras);
        }
        toolbar.append(actions, caption, status);
        workspace.prepend(toolbar);
        workspace.classList.add('has-compare-toolbar');
        oldActions?.remove();
        if (oldCard && !oldCard.contains(workspace)) oldCard.hidden = true;
    }
    /** SOFTM-COMPARE-TOOLBAR END */

    async function mountPublicMetrics(host,workspace,options){
        const cells=key=>[...workspace.querySelectorAll(`[data-compare-metric="${key}"] .care-compare-value`)];
        const staff=cells('staffRatio'),current=cells('current'),vacancy=cells('vacancy'),benefits=cells('benefits');
        const full=host.querySelectorAll('[data-benefit-summary]');
        if(!staff.length&&!current.length&&!full.length)return;
        const put=(cell,value,note,known)=>{
            if(!cell)return;
            cell.querySelector('strong').textContent=value;
            cell.querySelector('span').textContent=note;
            cell.dataset.tone=known?'confirmed':'unknown';
        };
        try{
            const [module,scopeApi]=await Promise.all([import('./care-detail-content.mjs'),import('./care-occupancy.mjs'),root.NhisStaticData?null:import('./nhis-static-data.js')]);
            await Promise.all(options.rows.map(async(row,i)=>{
                const serviceCode=String(row.t||'').split(',')[0];
                const payload=await root.NhisStaticData.detail(row.i,serviceCode).catch(()=>({}));
                if(!workspace.isConnected||host.querySelector('.care-compare-workspace')!==workspace)return;
                const parts=module.facilityDetailHtml(row,payload,{type:options.type,serviceCode});
                if(staff[i]){
                    const template=document.createElement('template');template.innerHTML=parts.capacityTop;
                    staff[i].replaceChildren(template.content.querySelector('.care-summary-staff-ratio'));
                }
                const scope=parts.scope;
                if(!scope){put(current[i],'미확인','',false);put(vacancy[i],'미확인','',false);put(benefits[i],'미확인','',false);return;}
                const missing=scopeApi.statusText(scope);
                const group=scope.multiple?(scope.known?'급여 합산':'합산 보류'):'단일 급여';
                const lines=scopeApi.benefitLines(scope).join(' / ');
                const n=scope.known?scope.known.value+'명':missing;
                const v=scope.places===null?missing:scope.places+'명';
                put(current[i],n,[group,scope.known?.day].filter(Boolean).join(' · '),!!scope.known);
                put(vacancy[i],v,group,scope.places!==null);
                put(benefits[i],row.tn||row.t,lines,!!scope.known);
                if(full[i])full[i].textContent=group+' · 현원 '+n+' · 남은자리 '+v+' / '+lines;
            }));
        }catch{
            [...staff,...current,...vacancy,...benefits,...full].forEach(cell=>cell.textContent='공개자료 미확인');
        }
    }
    async function mountCosts(host, options) {
        const workspace=host.querySelector('.care-compare-workspace');
        if(workspace)await mountPublicMetrics(host,workspace,options);
        highlightMetrics(workspace);
        highlightFullTables(host,options);
        if(workspace&&!workspace.dataset.highlightObserved){workspace.dataset.highlightObserved='true';new MutationObserver(()=>highlightMetrics(workspace)).observe(workspace,{subtree:true,childList:true,characterData:true});}
        // SOFTM-COMPARE-REPORT 날짜:20261210 : 현재 비교값을 그대로 읽을 수 있는 인쇄·PDF 보고서
        if(workspace&&workspace.dataset.single!=='true'&&!workspace.querySelector('[data-compare-report]')){
            const report=document.createElement('button');report.type='button';report.dataset.compareReport='';report.textContent='보고서';workspace.prepend(report);
            mountToolbar(workspace, host, options, report);
            report.onclick=async()=>{
                if(!root.CareRouteReport)await import('./care-route-report.js?v=20261228-file');
                root.CareRouteReport.open(null,options.rows,{title:'돌봄한눈 비교 보고서',capture:workspace.querySelector('.care-compare-main')});
            };
        }

        // SOFTM-KEY 날짜:20261121 : 동적 비교표에 공통 공개정보 로더와 집계를 연결
        void import('./care-service-facts.mjs?v=20261121-facts1').then(m=>{m.hydrateFacts(workspace||host);if(options.type==='daycare'&&options.rows.length>1)options.rows.forEach(row=>m.trackPilot('compare',String(row.i)));});
        try { const costs = await import('./care-comparison-cost.mjs?v=20261213-cost-settings1'); if(workspace?.isConnected&&host.querySelector('.care-compare-workspace')===workspace)await costs.mount(host, options); } // SOFTM-COMPARE-CORE-FIRST 날짜:20261122 : 비용 입력 위치 변경 모듈 캐시 갱신
        catch { host.querySelectorAll('[data-cost-index]').forEach(cell => { cell.querySelector('strong').textContent='계산기 연결 필요'; cell.querySelector('span').innerHTML='<a href="care-cost.html">월 예상 비용 계산기로 이동 →</a>'; }); }
    }
    root.CareComparisonWorkspace = Object.freeze({ createSelection, metricsFor, metricValue, render, renderFull, highlightMetrics, highlightFullTables, mountCosts });
    /** SOFTM-PERSONAL-COST END */
})(typeof window === 'undefined' ? globalThis : window);
/** SOFTM-GUIDED-COMPARE END */
// SOFTM-REMAINING-SLOTS 날짜:20261206 : 공개자료의 남은자리 명칭과 최신 자산을 화면 전반에서 일치
