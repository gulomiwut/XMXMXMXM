import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import '../public/manfin-v3.js';
const v=globalThis.ManFinV3;
const p={id:'p1',name:'Kopi',sku:'KOPI-1',unit:'kg',openingQty:10,openingValue:100000,minimum:2,sellingPrice:25000};
const base={business:{name:'UMKM'},opening:{date:'2026-12-01',inventory:100000},inventoryStartDate:'2026-12-01',products:[p],transactions:[]};
const tx=(id,type,date,amount,extra={})=>({id,type,date,amount,description:id,createdAt:1,...extra});
const data={...base,transactions:[
 tx('b','purchase_inventory_credit','2026-12-02',100000,{productId:'p1',quantity:5,party:'Pemasok',dueDate:'2026-12-25'}),
 tx('s','sale_credit','2026-12-03',100000,{productId:'p1',quantity:6,hpp:1,party:'Ani',dueDate:'2026-12-20'}),
 tx('r','return_credit','2026-12-04',20000,{productId:'p1',quantity:1,returnOf:'s'}),
 tx('c','collect_receivable','2026-12-05',30000,{settlesId:'s'}),
 tx('pay','pay_supplier','2026-12-06',40000,{settlesId:'b'})
]};
const out=v.rebuild(data);
assert.equal(out.transactions[1].hpp,80000);
assert.equal(out.transactions[2].hpp,13333);
assert.equal(out.stocks[0].qty,10);
assert.equal(out.stocks[0].value,133333);
assert.equal(out.ledger,133333);
assert.equal(out.debts.find(d=>d.tx.id==='s').remaining,50000);
assert.equal(out.debts.find(d=>d.tx.id==='b').remaining,60000);
assert.equal(v.dueStatus(out.debts[1],'2026-12-21')[1],'danger');
assert.equal(v.dueStatus(out.debts[0],'2026-12-21')[1],'warn');
assert.equal(data.transactions[1].hpp,1,'engine does not mutate source');
assert.throws(()=>v.rebuild({...data,transactions:[...data.transactions,tx('oversell','sale_cash','2026-12-07',100,{productId:'p1',quantity:11})]}),/Stok/);
assert.throws(()=>v.rebuild({...data,transactions:data.transactions.filter(t=>t.id!=='s')}),/Retur/);
assert.throws(()=>v.rebuild({...data,transactions:[...data.transactions,tx('overpay','collect_receivable','2026-12-07',50001,{settlesId:'s'})]}),/melebihi/);
assert.throws(()=>v.rebuild({...base,products:[{...p,openingValue:100001}]}),/alokasi/i);
assert.throws(()=>v.rebuild({...base,transactions:[tx('bad','sale_credit','2026-12-03',100,{dueDate:'2026-12-02',party:'Ani'})]}),/Jatuh tempo/);
assert.throws(()=>v.rebuild({...data,transactions:[...data.transactions,tx('overreturn','return_credit','2026-12-07',10000,{productId:'p1',quantity:6,returnOf:'s'})]}),/retur/i);
assert.throws(()=>v.rebuild({...base,products:[p,{...p,id:'p2'}]}),/duplikat/);
const empty=v.rebuild({business:{name:'Lama'},transactions:[tx('legacy','sale_cash','2026-12-01',30000,{hpp:12000})]});
assert.equal(empty.transactions[0].hpp,12000);
assert.equal(empty.stocks.length,0);
const drain=v.rebuild({...base,transactions:[tx('x','sale_cash','2026-12-02',250000,{productId:'p1',quantity:10})]});
assert.equal(drain.stocks[0].value,0);
assert.equal(drain.stocks[0].qty,0);
const fraction=v.rebuild({...base,transactions:[tx('x','sale_cash','2026-12-02',10000,{productId:'p1',quantity:0.123})]});
assert.equal(fraction.transactions[0].hpp,1230);
assert.equal(fraction.stocks[0].qty,9.877);
const legacyDebt=v.rebuild({...base,transactions:[tx('old','sale_credit','2026-12-02',20000)]}).debts[0];
assert.equal(v.dueStatus(legacyDebt,'2026-12-28')[0],'Belum ditautkan');
const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
for(const id of ['view-inventory','view-billing','v3ProductModal','v3TxProduct','v3TxQuantity','v3TxDue','v3TxSettle','v3DueBadge','v3DashboardNotice'])assert.ok(html.includes('id="'+id+'"'),id);
assert.ok(html.includes('src="/manfin-v3.js"'));
assert.ok(html.includes('v3Apply({...state,transactions:next})'));
assert.ok(html.includes('window.print()'));
console.log('PASS: V3.0 weighted-average HPP, partial quantities, inventory ledger reconciliation, sales returns, due dates, partial settlements, stock/overpayment rejection, legacy compatibility and UI wiring.');
