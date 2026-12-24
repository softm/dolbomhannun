/** SOFTM-DATA-UNIFIED START 날짜:20260904 : 두 지도가 같은 수집 자료의 압축 검색 인덱스를 읽고 파일 누락을 빈 목록으로 오인하지 않도록 통일 */
(function () {
    'use strict';
    const base = new URL('care/', CareWebConfig.dataBase);
    const tasks = new Map();

    function load(file) {
        if (tasks.has(file)) return tasks.get(file);
        const task = fetch(new URL(file, base), { cache: 'no-cache' }).then(async response => {
            if (!response.ok) throw new Error(`기관 자료를 불러오지 못했습니다. (${response.status})`);
            const bytes = new Uint8Array(await response.arrayBuffer());
            const compressed = bytes[0] === 0x1f && bytes[1] === 0x8b;
            if (compressed && typeof DecompressionStream !== 'function') throw new Error('기관 자료 압축 해제를 위해 브라우저를 최신 버전으로 업데이트해 주세요.');
            const text = compressed
                ? await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text()
                : new TextDecoder().decode(bytes);
            return JSON.parse(text);
        }).catch(error => { tasks.delete(file); throw error; });
        tasks.set(file, task);
        return task;
    }

    async function manifest() {
        const result = await load('manifest.json');
        if (!result.daycare?.file) throw new Error('기관 자료 목록이 올바르지 않습니다.');
        return result;
    }

    async function category(type) {
        const config = (await manifest())[type];
        if (!config) throw new Error('지원하지 않는 기관 유형입니다.');
        const rows = await load(`${config.file}?v=${encodeURIComponent(config.revision)}`);
        if (!Array.isArray(rows) || rows.length !== config.count || new Set(rows.map(row => row.i)).size !== rows.length) {
            throw new Error('기관 자료가 갱신 중입니다. 잠시 후 새로고침해 주세요.');
        }
        return rows;
    }

    window.CareData = Object.freeze({ manifest, category });
})();
/** SOFTM-DATA-UNIFIED END */

// NHIS 15127484 is a cumulative, service-specific snapshot, never a current grade.
(function (root) {
    const years = row => {
        const values = row?.nhisAYears;
        return Array.isArray(values) && values.length >= 5 && values.length <= 6 &&
            values.every((year, i) => Number.isInteger(year) && year >= 2009 && year <= 2023 &&
                (!i || year > values[i - 1])) ? values : [];
    };
    const count = row => years(row).length;
    const label = row => count(row) ? '누적 A ' + count(row) + '회' : '';
    function badge(row, compact = false, detail = false) {
        if (!count(row)) return '';
        const gold = row.g === 'A';
        if (!gold && (compact || (!detail && row.g !== 'B'))) return '';
        const text = (gold ? '장기우수 · ' : '') + label(row);
        const colors = gold ? 'background:#fff2bf;color:#704400;border:1px solid #d7ad42' :
            'background:#eff3f6;color:#334155;border:1px solid #cbd5e1';
        return '<span class="nhis-five-a" style="display:inline-block;vertical-align:middle;border-radius:7px;padding:1px 5px;font-size:12px;line-height:18px;font-weight:700;white-space:nowrap;' +
            colors + '" title="' + text + ' (2009~2023년)" aria-label="' + text + ' (2009~2023년)">' +
            (compact ? '★' : (gold ? '★ ' : '') + text) + '</span> ';
    }
    function detail(row) {
        if (!count(row)) return '';
        return '<aside style="margin:10px 0;padding:12px;border:1px solid #d8dee5;border-radius:10px;line-height:1.6;break-inside:avoid">' +
            badge(row, false, true) + '<div>A등급 평가연도 · ' + years(row).join(', ') + '</div>' +
            '<small>2009~2023년 해당 급여의 누적 이력입니다. 연속 횟수와 다를 수 있습니다.<br>' +
            '<a href="https://www.data.go.kr/data/15127484/fileData.do" target="_blank" rel="noopener noreferrer">국민건강보험공단</a> · 2024.03.22 발췌</small></aside>';
    }
    function matches(row, filters, grade) {
        const historic = filters.has('fiveA');
        if (historic && !count(row)) return false;
        return filters.size === Number(historic) || filters.has(grade);
    }
    root.CareFiveA = Object.freeze({count, label, badge, detail, matches});
})(globalThis);
