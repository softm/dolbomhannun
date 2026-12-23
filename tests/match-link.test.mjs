import { runInNewContext } from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { matchLinkRequested, matchLinkUrl } from '../care-match.js';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');

test('match link opens the popup from ?match=1 or #match', () => {
  assert.equal(matchLinkRequested('?type=daycare&match=1', ''), true);
  assert.equal(matchLinkRequested('?type=daycare', '#match'), true);
  assert.equal(matchLinkRequested('?type=daycare&match=0', ''), false);
  assert.equal(matchLinkRequested('?type=daycare', ''), false);
  assert.equal(matchLinkRequested('', ''), false);
});

test('opening the popup records a shareable link and closing removes it without losing search state', () => {
  const opened = matchLinkUrl('https://dolbomhannun.com/?type=daycare&p=%EC%84%9C%EC%9A%B8', true);
  assert.equal(opened.searchParams.get('match'), '1');
  assert.equal(opened.searchParams.get('type'), 'daycare');
  const closed = matchLinkUrl(opened.href, false);
  assert.equal(closed.searchParams.has('match'), false);
  assert.equal(closed.searchParams.get('p'), '서울');
  assert.equal(matchLinkUrl('https://dolbomhannun.com/?type=daycare#match', false).hash, '');
});

test('map page auto-opens the match dialog from the link and keeps versions aligned', () => {
  const match = read('care-match-dialog.js'), map = read('map-experience.js'), index = read('index.html'), sw = read('sw.js'), picker = read('care-category-picker.js');
  const entry = index.indexOf("import('./care-match-dialog.js?v=20261224-guardian5')");
  assert.ok(entry > 0 && entry < index.indexOf('src="care-data.js'));
  assert.ok(read('care-match.js').includes("from './care-match-dialog.js?v=20261224-guardian5'"));
  assert.match(match, /if \(matchLinkRequested\(globalThis\.location\?\.search, globalThis\.location\?\.hash\)\) open\(\)/);
  assert.match(match, /dialog\.addEventListener\('close', \(\) => \{\s*if\(dialog.open\)return;\s*syncMatchLink\(false\);/);
  assert.match(map, /care-match\.js\?v=20261224-guardian5/);
  assert.match(index, /map-experience\.js\?v=20261224-guardian5/);
  assert.match(index, /care-category-picker\.js\?v=20261221-match-link1/);
  assert.match(picker, /url\.searchParams\.get\('match'\)==='1'\|\|url\.hash==='#match'/);
  assert.match(sw, /hannun-pwa-shell-20261224-guardian5-safe-/);
});

test('match navigation bypasses stale HTML without changing ordinary navigation or offline fallback', async () => {
  const listeners = {}, writes = [], loads = [];
  const origin = 'https://dolbomhannun.kr';
  let offline = false;
  runInNewContext(read('sw.js'), {
    URL, importScripts() {},
    self: { location: new URL('/sw.js', origin), addEventListener(type, fn) { listeners[type] = fn; } },
    caches: {
      open: async () => ({ put: async key => writes.push(key), add: async key => writes.push(key) }),
      match: async key => key === origin + '/' ? 'offline shell' : undefined
    },
    fetch: async (request, options) => {
      loads.push(options?.cache);
      if (offline) throw Error('offline');
      return { ok: true, clone: () => ({}), version: options?.cache === 'reload' ? 'new' : 'old' };
    }
  });
  function visit(path) {
    let result;
    listeners.fetch({ request: { method: 'GET', mode: 'navigate', url: origin + path },
      respondWith(value) { result = value; } });
    return result;
  }
  assert.equal((await visit('/?match=1')).version, 'new');
  assert.equal((await visit('/index.html?type=facility&match=1')).version, 'new');
  await visit('/?match=0');
  await visit('/care-account.html');
  assert.deepEqual(loads, ['reload', 'reload', undefined, 'reload']);
  let precache;
  listeners.message({ data: { type: 'PRECACHE_URLS', urls: [origin + '/?match=1&q=private',
      origin + '/care-analysis.html?type=daycare&embedded=1&entry=needs',
      origin + '/care-share.html#sample',origin + '/care-record.html?key=test&v=1',
      origin + '/api/me/workspace',origin + '/guardian-entry.css?v=20261224-guardian5'] },
    waitUntil(value) { precache = value; } });
  await precache;
  assert.deepEqual(writes, [origin + '/', origin + '/index.html', origin + '/', origin + '/care-account.html',origin + '/guardian-entry.css?v=20261224-guardian5']);
  offline = true;
  assert.equal(await visit('/?match=1'), 'offline shell');
});
