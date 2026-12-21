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
  const match = read('care-match.js'), map = read('map-experience.js'), index = read('index.html'), sw = read('sw.js'), picker = read('care-category-picker.js');
  assert.match(match, /if \(matchLinkRequested\(globalThis\.location\?\.search, globalThis\.location\?\.hash\)\) void open\(\)/);
  assert.match(match, /dialog\.addEventListener\('close', \(\) => \{ syncMatchLink\(false\);/);
  assert.match(map, /care-match\.js\?v=20261221-match-link1/);
  assert.match(index, /map-experience\.js\?v=20261221-match-link1/);
  assert.match(index, /care-category-picker\.js\?v=20261221-match-link1/);
  assert.match(picker, /url\.searchParams\.get\('match'\)==='1'\|\|url\.hash==='#match'/);
  assert.match(sw, /hannun-pwa-shell-20261221-match-link1-/);
});
