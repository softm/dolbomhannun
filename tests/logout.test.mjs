import test from 'node:test';
import assert from 'node:assert/strict';
import {acceptSession,currentSession,logout} from '../care-member-api.mjs';

function setup(t,responses){
 acceptSession({csrf:'old',user:{id:'1'}});
 const calls=[];
 t.mock.method(globalThis,'fetch',async(url,options)=>{
  calls.push([new URL(url).pathname,options.headers.get('X-CSRF-Token')]);
  const [status,body]=responses.shift();
  return Response.json(body,{status});
 });
 return calls;
}
const stale=[403,{error:{code:'csrf_invalid'}}];
const fresh=[200,{data:{csrf:'new',user:{id:'1'}}}];
test('logout renews stale CSRF once and revokes the server session',async t=>{
 const calls=setup(t,[stale,fresh,[200,{data:{loggedOut:true}}]]);
 await logout();
 assert.deepEqual(calls,[['/api/auth/logout','old'],['/api/auth/session',null],['/api/auth/logout','new']]);
 assert.equal(currentSession(),null);
});
test('expired login is already signed out',async t=>{
 setup(t,[[401,{error:{code:'authentication_required'}}]]);
 await logout();
 assert.equal(currentSession(),null);
});
test('persistent rejection does not fake a logout or loop',async t=>{
 const calls=setup(t,[stale,fresh,stale]);
 await assert.rejects(logout(),{code:'csrf_invalid'});
 assert.equal(calls.length,3);
 assert.equal(currentSession().csrf,'new');
});
