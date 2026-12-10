import test from 'node:test';
import assert from 'node:assert/strict';
import {searchProviders,providerNames} from '../lib/providers.js';
import {platformSetFromAny} from '../lib/platforms.js';
import {searchAviSeek} from '../lib/aviseek.js';
const id=n=>`avtr_00000000-0000-0000-0000-${String(n).padStart(12,'0')}`;
const json=(data,status=200,headers={})=>new Response(JSON.stringify(data),{status,headers});
test('new optional providers use separate public endpoints and normalise results',async()=>{
 const original=globalThis.fetch,urls=[];
 try{globalThis.fetch=async url=>{urls.push(String(url));return json([{id:id(urls.length),releaseStatus:'public',platforms:['PC']}]);};
  const r=await searchProviders({query:'dog',providers:['VRCNDb','VRCove'],limit:10});
  assert.deepEqual(urls.map(x=>new URL(x).origin),['https://db.vrcnext.com','https://vrcove.st']);
  assert.equal(r.avatars.length,2);assert.equal(r.health[0].confirmed,1);
  assert.ok(providerNames().includes('VRCove'));
 }finally{globalThis.fetch=original;}
});
test('confirmed results survive latest search truncation even with older timestamps',async()=>{
 const original=globalThis.fetch;
 try{globalThis.fetch=async url=>json(String(url).includes('paw-api')?[{id:id(1),updatedAt:'2026-12-01'},{id:id(2),updatedAt:'2026-11-01'}]:[{id:id(3),platforms:['Quest'],updatedAt:'2025-01-01'}]);
 const r=await searchProviders({mode:'latest',providers:['PAW','VRCWB'],limit:1});
 assert.equal(r.avatars[0].id,id(3));assert.equal(r.totalConfirmed,1);assert.equal(r.totalUnique,3);
 }finally{globalThis.fetch=original;}
});
test('platform codes and case insensitive flags are supported without guessing',()=>{
 assert.deepEqual(platformSetFromAny({platformCode:'wai'}),['PC','Android','iOS']);
 assert.deepEqual(platformSetFromAny({platforms:{PC:true,Android:false,iOS:true}}),['PC','iOS']);
 assert.deepEqual(platformSetFromAny({performance:{pc:'garbage',android:'None'}}),[]);
});
test('NekoSune uses public v1 limit and excludes explicit private and unlisted results',async()=>{
 const original=globalThis.fetch;
 try{globalThis.fetch=async url=>{const u=new URL(url);assert.equal(u.pathname,'/api/v1/avatars/search');assert.equal(u.searchParams.get('limit'),'12');return json({data:[{id:id(1),releaseStatus:'public'},{id:id(2),releaseStatus:'private'},{id:id(3),unlisted:true}]});};
 const r=await searchProviders({query:'fox',providers:['NSVR'],limit:12});assert.deepEqual(r.avatars.map(a=>a.id),[id(1)]);
 }finally{globalThis.fetch=original;}
});
test('AviSeek partial rate limit preserves successful page and retry-after',async()=>{
 let calls=0;const r=await searchAviSeek('test-relaunch',{limit:501,fetchImpl:async()=>++calls===1?json({avatars:[{id:id(1),platforms:['pc']}],nextOffset:500}):json({},429,{'Retry-After':'420'})});
 assert.equal(r.count,1);assert.equal(r.partialState,'rate-limited');assert.equal(r.retryAfter,'420');
});
