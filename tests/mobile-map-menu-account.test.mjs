import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const context=vm.createContext({});
for(const source of ['care-map-focus.js','care-mobile-focus.js'])vm.runInContext(read(source),context);
const {focusAction,isTap}=context.CareMapFocus;
const {canCollapseToolbar}=context.CareMobileFocus;

test('mobile background tap folds toolbar, desktop still exits full map',()=>{
 assert.equal(focusAction(true,true),'collapse-menu');
 assert.equal(focusAction(true,false),'leave');
 assert.equal(focusAction(false,true),null);
 assert.equal(focusAction(false,false),null);
});
test('map toolbar collapses only on the active mobile map, never over a modal or filters',()=>{
 const open={enabled:true,mode:'map',collapsed:false,immersive:false,overlayOpen:false,filtersOpen:false,typeOpen:false};
 assert.equal(canCollapseToolbar(open),true);
 for(const key of ['collapsed','immersive','overlayOpen','filtersOpen','typeOpen'])assert.equal(canCollapseToolbar({...open,[key]:true}),false,key);
 assert.equal(canCollapseToolbar({...open,enabled:false}),false);
 assert.equal(canCollapseToolbar({...open,mode:'list'}),false);
});
test('drag, multi-touch, cancelled or long pointer gestures are not map taps',()=>{
 const start={id:1,x:20,y:30,time:100,multi:false,moved:false};
 const end={id:1,x:21,y:31,time:200,inside:true};
 assert.equal(isTap(start,end),true);
 assert.equal(isTap({...start,moved:true},end),false);
 assert.equal(isTap({...start,multi:true},end),false);
 assert.equal(isTap(start,{...end,x:50}),false);
 assert.equal(isTap(start,{...end,time:800}),false);
 assert.equal(isTap(start,{...end,inside:false}),false);
 assert.equal(isTap(start,{...end,id:2}),false);
});
test('one shared account slot replaces X on the mobile toolbar and restores its original position',()=>{
 const mobile=read('care-mobile-focus.js'),account=read('care-account-menu.mjs'),css=read('care-mobile-focus.css');
 assert.doesNotMatch(mobile,/data-mobile-focus="close"/);
 assert.match(mobile,/data-mobile-account-dock="expanded"/);
 assert.match(mobile,/data-mobile-account-dock="collapsed"/);
 assert.match(account,/collapsed\?'\[data-mobile-account-dock="collapsed"\]':'\[data-mobile-account-dock="expanded"\]'/);
 assert.doesNotMatch(account,/if\(dock&&body\.classList\.contains\('care-mobile-map-menu-collapsed'\)\)menu\.close/);
 assert.match(css,/body\.care-mobile-map-menu-collapsed:not\(\.care-mobile-map-immersive\) \.care-mobile-account-dock--collapsed \{ display:block;/);
 assert.match(account,/const menu=mountSiteAccount\(/);
 assert.match(account,/matchMedia\('\(max-width:1000px\)'\)/);
 assert.match(account,/body\.dataset\.careMode==='map'/);
 assert.match(account,/const parent=dock\|\|originalParent/);
 assert.match(account,/parent\.append\(slot\)/);
 assert.match(css,/\.care-mobile-account-dock #hcCommonAccountSlot\s*\{ position:static;/);
 assert.match(mobile,/function setMenuCollapsed\(active\) \{[\s\S]*?menuButton\.hidden = !collapsed;\s*update\(\)/);
 assert.doesNotMatch(mobile.match(/function setMenuCollapsed\(active\) \{[\s\S]*?function collapseMenu/)[0],/closeSheet\(\)|config\.search\(/);
});
test('updated map toolbar assets have versioned URLs and are present in generated PWA shell',()=>{
 const index=read('index.html'),shell=read('member-shell.js');
 for(const asset of ['care-mobile-focus.css','care-mobile-focus.js','care-map-focus.js']){
  assert.ok(index.includes(asset+'?v='+(asset==='care-map-focus.js'?'20261219-mobile-account1':asset==='care-mobile-focus.css'?'20261227-research1':'20261225-hannun0432')),asset);
  assert.ok(shell.includes('"'+asset+'"'),asset);
 }
});

test('mobile map keeps share above layers when expanded and hides only layers on collapse',()=>{
 const side=read('care-mobile-focus.js').match(/<div class="care-mobile-focus-side">(.*?)<\/div>/)[1];
 assert.deepEqual([...side.matchAll(/data-mobile-focus="(.*?)"/g)].map(m=>m[1]),['share','layers']);
 const rule=read('care-mobile-focus.css').split('\n').find(line=>line.includes('care-mobile-map-menu-collapsed')&&line.includes('.care-mobile-focus-side'));
 assert.match(rule,/\.care-mobile-focus-side \[data-mobile-focus="layers"\]/);
 assert.doesNotMatch(rule,/\.care-mobile-focus-side,|data-mobile-focus="share"/);
});
