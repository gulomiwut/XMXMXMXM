// Exercise actual presence UI functions using a simulated browser DOM.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const src=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
for(const id of ['presencePanel','refreshPresence','presenceList','presenceOnlineCount','presenceOfflineCount','presenceUnknownCount','presenceSearch','presenceFilter','presenceMeta']){
 assert.equal((src.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
}
const start=src.indexOf('  let presenceSnapshot='),end=src.indexOf('  const api = async',start);
assert.ok(start>=0&&end>start);
const map=new Map();
function el(id){if(!map.has(id))map.set(id,{value:'',textContent:'',innerHTML:'',dataset:{},disabled:false,classList:{contains:()=>true}});return map.get(id);}
el('presenceFilter').value='online';
const requests=[],checkedAt=Date.now(),sample={users:[
 {id:'one',username:'popice',businessName:'<Pop Ice>',ownerName:'Pemilik',online:true,lastSeenAt:checkedAt},
 {id:'two',username:'garden',businessName:'Garden',ownerName:'Joseph',online:false,lastSeenAt:checkedAt-240000},
 {id:'three',username:'never',businessName:'Belum masuk',ownerName:'',online:false,lastSeenAt:null}
],checkedAt,windowSeconds:120};
let error=false;
const ctx=vm.createContext({$:el,Date,onlineUser:{id:'admin',role:'admin'},getSession:()=>({role:ctx.onlineUser?.role}),document:{visibilityState:'visible'},escapeHtml:v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;'),api:async(path,method,payload)=>{requests.push({path,method,payload});if(error)throw Error('Network unavailable');return sample;}});
const run=code=>vm.runInContext(code,ctx);
run(src.slice(start,end));
await run('refreshPresence()');
assert.equal(el('presenceOnlineCount').textContent,'1');assert.equal(el('presenceOfflineCount').textContent,'1');assert.equal(el('presenceUnknownCount').textContent,'1');
assert.match(el('presenceList').innerHTML,/&lt;Pop Ice&gt;/);assert.doesNotMatch(el('presenceList').innerHTML,/Garden/);
el('presenceFilter').value='all';run('renderPresence()');assert.match(el('presenceList').innerHTML,/Garden/);assert.match(el('presenceList').innerHTML,/Belum masuk/);
el('presenceSearch').value='Joseph';run('renderPresence()');assert.match(el('presenceList').innerHTML,/Garden/);assert.doesNotMatch(el('presenceList').innerHTML,/popice/);
error=true;await run('refreshPresence()');assert.equal(el('presenceOnlineCount').textContent,'—');assert.match(el('presenceList').innerHTML,/Status belum tersedia/);
error=false;ctx.onlineUser={id:'user',role:'user'};
let n=requests.length;await run('refreshPresence()');assert.equal(requests.length,n);
ctx.document.visibilityState='hidden';await run('pingPresence()');assert.equal(requests.length,n);
ctx.document.visibilityState='visible';await run('pingPresence()');assert.equal(requests.at(-1).path,'/api/auth/presence');assert.equal(requests.at(-1).method,'POST');assert.equal(Object.keys(requests.at(-1).payload).length,0);
n=requests.length;await run('pingPresence()');assert.equal(requests.length,n);
ctx.onlineUser=null;run('resetPresenceView()');assert.equal(el('presenceFilter').value,'online');assert.equal(el('presenceOnlineCount').textContent,'—');
console.log('PASS: presence display, filters, escaping, failure state, administrator check, visible-tab heartbeat, throttle, and logout cleanup.');
