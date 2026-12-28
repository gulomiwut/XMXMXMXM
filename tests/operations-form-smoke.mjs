// Exercise the real inline v3 form functions using a lightweight DOM test double.
// The calculation and state mutation use the same shared inventory engine as production.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import '../public/manfin-v3.js';
const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const v3code=html.slice(html.indexOf('  const v3=globalThis.ManFinV3;'),html.indexOf('  function v3Invoice('));
const save=html.slice(html.indexOf('  function saveTransaction('),html.indexOf('  const OPENING_IDS'));
const open=html.slice(html.indexOf('  function openTransaction('),html.indexOf('  function updateTransactionFields('));
const init=html.slice(html.indexOf('  function v3Init()'),html.indexOf('  function init(){',html.indexOf('  function v3Init()')));
const els=new Map();
function el(id){
 if(!els.has(id)){
  const cl=new Set(),listeners={};
  els.set(id,{id,value:'',textContent:'',innerHTML:'',open:false,readOnly:false,classList:{toggle(n,on){if(on)cl.add(n);else cl.delete(n)},add(n){cl.add(n)},remove(n){cl.delete(n)},contains(n){return cl.has(n)}},
   addEventListener(event,f){(listeners[event]??=[]).push(f)},fire(event){for(const f of listeners[event]||[])f({target:this,preventDefault(){}})},showModal(){this.open=true},close(){this.open=false},reset(){}});
 }return els.get(id);
}
const ctx=vm.createContext({ManFinV3:globalThis.ManFinV3,crypto:globalThis.crypto,$:el,console,Math,Date,
  escapeHtml:s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'),
  number:x=>Math.max(0,Math.round(Number(x)||0)),rupiah:x=>'Rp'+x,fmtDate:x=>x,
  normalizeCategory:()=> 'Stok',categoryOptions:()=>['Stok'],toast(){},confirm:()=>true,updateTransactionFields(){},saveState(){},
  go(){},document:{addEventListener(){}},state:{business:{name:'Test'},products:[],inventoryStartDate:'',transactions:[]},isoToday:'2026-12-28'});
vm.runInContext(v3code+open+save+init+'\n v3Init();',ctx);
const run=code=>vm.runInContext(code,ctx);
const set=(id,v)=>{el(id).value=String(v)};
const submit={preventDefault(){}};
ctx.e=submit;
run('v3OpenProduct()');set('v3Name','Pop Ice');set('v3Unit','gelas');set('v3Price',5000);set('v3Base','2026-12-27');set('v3StockMode','new');el('v3StockMode').fire('change');
set('v3StockDate','2026-12-28');set('v3StockMethod','Tunai');set('v3OpeningQty',10);set('v3OpeningUnitCost',3000);el('v3OpeningUnitCost').fire('input');
assert.equal(Number(el('v3OpeningValue').value),30000);
run('v3SaveProduct(e)');assert.equal(ctx.state.products.length,1);assert.equal(ctx.state.products[0].sku,'BRG-001');assert.equal(ctx.state.transactions.length,1);assert.equal(ctx.state.transactions[0].amount,30000);assert.equal(ctx.state.transactions[0].quantity,10);
const pid=ctx.state.products[0].id;ctx.pid=pid;
run('openTransaction()');set('txDate','2026-12-28');set('txType','sale_cash');set('v3TxProduct',pid);el('v3TxProduct').fire('change');set('v3TxQuantity',5);el('v3TxQuantity').fire('input');
assert.equal(Number(el('txAmount').value),25000);assert.equal(Number(el('txHpp').value),15000);assert.match(el('v3TxCostPreview').innerHTML,/Rp10000/);
run('saveTransaction(e)');assert.equal(ctx.state.transactions.length,2);assert.equal(ctx.state.transactions[1].hpp,15000);
// Link an existing purchase without creating an additional expense.
ctx.state={business:{name:'Test'},products:[],inventoryStartDate:'',transactions:[{id:'manual',date:'2026-12-28',type:'purchase_inventory_cash',amount:7000,description:'Belanja stok',createdAt:1}]};
run('v3OpenProduct()');set('v3Name','Es');set('v3Unit','gelas');set('v3Price',3000);set('v3Base','2026-12-27');set('v3StockMode','link');el('v3StockMode').fire('change');set('v3ExistingPurchase','manual');el('v3ExistingPurchase').fire('change');set('v3OpeningQty',7);el('v3OpeningQty').fire('input');
assert.equal(Number(el('v3OpeningValue').value),7000);run('v3SaveProduct(e)');assert.equal(ctx.state.transactions.length,1);assert.equal(ctx.state.transactions[0].amount,7000);assert.equal(ctx.state.transactions[0].quantity,7);assert.equal(globalThis.ManFinV3.rebuild(ctx.state).stocks[0].average,1000);
// Old manual sales keep original total when linked to a product, even if quantity changes.
ctx.state.transactions.push({id:'old-sale',date:'2026-12-28',type:'sale_cash',amount:4500,description:'jualan lama',createdAt:2,hpp:0});
ctx.pid=ctx.state.products[0].id;
run('openTransaction(state.transactions[1])');set('v3TxProduct',ctx.pid);el('v3TxProduct').fire('change');set('v3TxQuantity',2);el('v3TxQuantity').fire('input');
assert.equal(Number(el('txAmount').value),4500);
assert.equal(Number(el('txHpp').value),2000);
run('saveTransaction(e)');assert.equal(ctx.state.transactions[1].amount,4500);assert.equal(ctx.state.transactions[1].hpp,2000);
console.log('PASS V3.0.1 form smoke: new stock purchase, auto SKU, live total/HPP/laba, safe existing purchase link, and existing sales total preserved.');

// Create retail stock from 2 cartons and a single total — no per-unit price input.
ctx.state={business:{name:'Retail'},products:[],inventoryStartDate:'',transactions:[]};
run('v3OpenProduct()');set('v3Name','Air mineral');set('v3Unit','botol');set('v3Price',2500);set('v3Base','2026-12-27');set('v3StockMode','new');el('v3StockMode').fire('change');set('v3StockDate','2026-12-28');set('v3StockMethod','Tunai');
set('v3StockPackMode','dus');el('v3StockPackMode').fire('change');set('v3StockPackCount',2);set('v3StockPackContents',24);el('v3StockPackContents').fire('input');set('v3OpeningValue',96000);el('v3OpeningValue').fire('input');
assert.equal(Number(el('v3OpeningQty').value),48);assert.equal(Number(el('v3OpeningUnitCost').value),2000);
run('v3SaveProduct(e)');assert.equal(ctx.state.transactions[0].quantity,48);assert.equal(ctx.state.transactions[0].amount,96000);assert.equal(ctx.state.transactions[0].pack.count,2);
ctx.pid=ctx.state.products[0].id;
run('openTransaction()');set('txDate','2026-12-28');set('txType','purchase_inventory_cash');el('txType').fire('change');set('v3TxProduct',ctx.pid);el('v3TxProduct').fire('change');
set('v3TxPackMode','dus');el('v3TxPackMode').fire('change');set('v3TxPackCount',1);set('v3TxPackContents',24);el('v3TxPackContents').fire('input');set('txAmount',60000);el('txAmount').fire('input');
assert.equal(Number(el('v3TxQuantity').value),24);assert.equal(Number(el('v3TxUnitPrice').value),2500);run('saveTransaction(e)');assert.equal(ctx.state.transactions[1].pack.contents,24);
run('openTransaction()');set('txDate','2026-12-28');set('txType','sale_cash');set('v3TxProduct',ctx.pid);el('v3TxProduct').fire('change');set('v3TxQuantity',6);el('v3TxQuantity').fire('input');
assert.equal(Number(el('txHpp').value),13000);
run('saveTransaction(e)');assert.equal(ctx.state.transactions[2].hpp,13000);
// When reopening the bulk purchase, the original package count and total are retained.
run('openTransaction(state.transactions[1])');assert.equal(el('v3TxPackMode').value,'dus');assert.equal(Number(el('v3TxPackContents').value),24);assert.equal(Number(el('txAmount').value),60000);
console.log('PASS V3.0.2 purchase in cartons, total-only cost, adjusted weighted-average HPP, and reopening a saved carton purchase.');
