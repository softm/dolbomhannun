import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const { saveBlob } = await import('../care-member-api.mjs');

test('앱 저장 연결에 파일명·형식·내용을 전달한다', async () => {
  const previousReader = globalThis.FileReader;
  const previousBridge = globalThis.hannunSaveFile;
  let received;
  globalThis.FileReader = class {
    readAsDataURL(blob) {
      blob.arrayBuffer().then(buffer => {
        this.result = `data:${blob.type};base64,${Buffer.from(buffer).toString('base64')}`;
        this.onload();
      }, () => this.onerror());
    }
  };
  globalThis.hannunSaveFile = value => { received = value; return true; };
  try {
    await saveBlob(new Blob(['xlsx'], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), '비교.xlsx');
    assert.deepEqual(received, {
      name: '비교.xlsx',
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      base64: Buffer.from('xlsx').toString('base64')
    });
  } finally {
    globalThis.FileReader = previousReader;
    globalThis.hannunSaveFile = previousBridge;
  }
});

test('앱 저장 한도를 넘는 파일은 변환 전에 차단한다', async () => {
  const previousBridge = globalThis.hannunSaveFile;
  globalThis.hannunSaveFile = () => true;
  try {
    await assert.rejects(saveBlob(new Blob([new Uint8Array(25 * 1024 * 1024 + 1)], { type: 'application/pdf' }), 'large.pdf'), /25MB/);
  } finally {
    globalThis.hannunSaveFile = previousBridge;
  }
});

test('모든 엑셀 내보내기가 공통 앱 저장 함수를 사용한다', async () => {
  const index = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const map = await readFile(new URL('../map-experience.js', import.meta.url), 'utf8');
  assert.doesNotMatch(index, /writeFileXLSX\s*\(/);
  assert.doesNotMatch(map, /writeFileXLSX\s*\(/);
  assert.match(index, /saveBlob\(new Blob/);
  assert.match(map, /saveBlob\(new Blob/);
});

 test('report sharing is explicitly opt-in', async () => {
 const reader=globalThis.FileReader,bridge=globalThis.hannunSaveFile;
 let received;
 globalThis.FileReader=class {readAsDataURL(){this.result='data:application/pdf;base64,cGRm';this.onload();}};
 globalThis.hannunSaveFile=data=>{received=data;return true;};
 try {await saveBlob(new Blob(['pdf'],{type:'application/pdf'}),'report.pdf',{share:true});assert.equal(received.share,true);}
 finally {globalThis.FileReader=reader;globalThis.hannunSaveFile=bridge;}
 });

 test('detail report pagination preserves rows and comparison routing',async()=>{await import('../care-route-report.js');const {detailPageRanges,isDetailCapture}=globalThis.CareRouteReport;assert.deepEqual(detailPageRanges(2000,1000,[900,1100],[[900,1100]]),[[0,900],[900,1900],[1900,2000]]);assert.equal(isDetailCapture({id:'detailSheet'}),true);assert.equal(isDetailCapture({matches:()=>true}),true);assert.equal(isDetailCapture({matches:()=>false}),false);});
