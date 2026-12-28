/* ManFin SmartBook 3.0 — shared, deterministic inventory and receivable engine. */
(function(g){
'use strict';
const sale=['sale_cash','sale_credit'],purchase=['purchase_inventory_cash','purchase_inventory_credit'],returns=['return_cash','return_credit'];
const credit=['sale_credit','purchase_inventory_credit','expense_credit','tax_expense_credit'];
const settlements={collect_receivable:'sale_credit',pay_supplier:'purchase_inventory_credit',pay_expense_payable:'expense_credit',pay_tax:'tax_expense_credit',return_credit:'sale_credit'};
const fail=m=>{throw new Error(m)};
const dateOK=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&!isNaN(Date.parse(d))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
const money=n=>Number.isSafeInteger(Number(n))&&Number(n)>=0&&Number(n)<=1e12;
const units=n=>{const v=Number(n);if(!Number.isFinite(v)||v<0||v>1e9||Math.abs(v*1000-Math.round(v*1000))>0.0001)fail('Jumlah stok harus positif atau nol, maksimal 3 angka desimal.');return Math.round(v*1000)};
const cmp=(a,b)=>a.date.localeCompare(b.date)||(Number(a.createdAt)||0)-(Number(b.createdAt)||0)||a.id.localeCompare(b.id);
const portion=(value,qty,total)=>Number((BigInt(value)*BigInt(qty)*2n+BigInt(total))/(2n*BigInt(total)));
function ledgerInventory(data,asOf){
 const opening=data.opening;let balance=opening&&opening.date<=asOf?Number(opening.inventory)||0:0;
 for(const tx of data.transactions){if(tx.date>asOf||opening&&tx.date<=opening.date)continue;
 if(purchase.includes(tx.type))balance+=Number(tx.amount)||0;
 else if(sale.includes(tx.type))balance-=Number(tx.hpp)||0;
 else if(returns.includes(tx.type))balance+=Number(tx.hpp)||0;}
 return balance;
}
function rebuild(data){
 const products=data.products??[],base=data.inventoryStartDate||'',stocks=new Map(),ids=new Set(),skus=new Set(),allocated=0;
 if(!Array.isArray(products)||products.length>2000)fail('Daftar produk tidak valid atau melebihi 2.000 produk.');
 if(products.length&&(!dateOK(base)||data.opening&&base<data.opening.date))fail('Tanggal awal stok tidak boleh sebelum saldo awal akuntansi.');
 let total=0;
 for(const p of products){
 if(!p||typeof p.id!=='string'||!p.id||ids.has(p.id)||typeof p.name!=='string'||!p.name.trim()||p.name.length>150||typeof p.sku!=='string'||!p.sku.trim()||p.sku.length>80||skus.has(p.sku.trim().toLowerCase())||typeof p.unit!=='string'||!p.unit.trim()||p.unit.length>40||!money(p.sellingPrice)||!money(p.openingValue))fail('Data produk atau SKU tidak valid/duplikat.');
 ids.add(p.id);skus.add(p.sku.trim().toLowerCase());
 const q=units(p.openingQty),min=units(p.minimum),v=Number(p.openingValue);
 if(!q&&v)fail('Nilai stok awal harus nol jika jumlah stok awal nol.');
 total+=v;stocks.set(p.id,{product:p,qty:q,value:v,minimum:min});
 }
 if(total>Math.max(0,ledgerInventory(data,base)))fail('Alokasi nilai stok awal melebihi saldo persediaan pada tanggal awal. Catat saldo awal dahulu, atau gunakan nol dan catat pembelian baru.');
 const transactions=data.transactions.map(t=>({...t})),seen=new Map(),debts=new Map(),returned=new Map();
 const tracked=transactions.some(t=>t.productId||t.returnOf||t.settlesId||t.dueDate||t.party);
 for(const t of transactions.sort(cmp)){
 if(seen.has(t.id)&&tracked)fail('ID transaksi duplikat.');
 const p=t.productId?stocks.get(t.productId):null,link=t.returnOf?seen.get(t.returnOf):null;
 if(t.productId&&!p)fail('Produk transaksi tidak ditemukan.');
 if(t.productId||t.returnOf||t.settlesId||t.dueDate||t.party){
 if(!dateOK(t.date)||!money(t.amount)||Number(t.amount)<=0)fail('Tanggal atau nominal transaksi terkait tidak valid.');
 if(t.party!=null&&(typeof t.party!=='string'||t.party.length>150))fail('Nama pihak tidak valid.');
 if(t.dueDate&&(!credit.includes(t.type)||!dateOK(t.dueDate)||t.dueDate<t.date))fail('Jatuh tempo harus sama atau setelah tanggal transaksi kredit.');
 }
 if(t.returnOf){
 if(!link||!returns.includes(t.type)||link.type!==(t.type==='return_cash'?'sale_cash':'sale_credit')||!p||link.productId!==t.productId)fail('Retur harus terkait dengan penjualan produk yang benar dan lebih dahulu tercatat.');
 }
 if(p){
 if(!sale.includes(t.type)&&!purchase.includes(t.type)&&!returns.includes(t.type))fail('Jenis transaksi tidak mendukung persediaan otomatis.');
 if(t.date<=base||data.opening&&t.date<=data.opening.date)fail('Transaksi produk harus setelah tanggal awal persediaan dan saldo awal.');
 const q=units(t.quantity);if(!q)fail('Jumlah produk harus lebih dari nol.');
 if(purchase.includes(t.type)){p.qty+=q;p.value+=Number(t.amount);t.hpp=0}
 else if(sale.includes(t.type)){
 if(q>p.qty)fail('Stok '+p.product.name+' tidak cukup pada '+t.date+'.');
 t.hpp=portion(p.value,q,p.qty);p.qty-=q;p.value-=t.hpp;
 }else{
 if(!link)fail('Pilih penjualan asli untuk retur produk.');
 const r=returned.get(link.id)||{qty:0,amount:0,hpp:0};
 const original=units(link.quantity),next=r.qty+q,amount=r.amount+Number(t.amount);
 if(next>original||amount>Number(link.amount))fail('Total retur melebihi jumlah atau nominal penjualan asli.');
 const hpp=portion(Number(link.hpp),next,original);t.hpp=hpp-r.hpp;p.qty+=q;p.value+=t.hpp;returned.set(link.id,{qty:next,amount,hpp});
 }
 if(!Number.isSafeInteger(p.qty)||!Number.isSafeInteger(p.value)||p.value<0)fail('Nilai persediaan terlalu besar.');
 }else if(t.quantity||t.returnOf)fail('Jumlah produk atau retur membutuhkan produk yang valid.');
 if(credit.includes(t.type))debts.set(t.id,{tx:t,remaining:Number(t.amount),payments:[],tracked:Boolean(t.party||t.dueDate)});
 const target=t.settlesId|| (t.type==='return_credit'?t.returnOf:'');
 if(t.settlesId&&t.returnOf&&t.settlesId!==t.returnOf)fail('Tautan retur dan tagihan harus sama.');
 if(target){
 const debt=debts.get(target);if(!debt||settlements[t.type]!==debt.tx.type)fail('Pilih tagihan yang sesuai dan tercatat lebih dahulu.');
 if(Number(t.amount)>debt.remaining)fail('Pembayaran/retur melebihi sisa tagihan '+debt.tx.description+'.');
 debt.remaining-=Number(t.amount);debt.payments.push(t);
 }
 seen.set(t.id,t);
 }
 // Keep input order for original UI and backup compatibility.
 const byId=new Map(transactions.map(t=>[t.id,t]));
 return {transactions:tracked?data.transactions.map(t=>byId.get(t.id)):data.transactions.map(t=>({...t})),stocks:[...stocks.values()].map(s=>({...s,qty:s.qty/1000,minimum:s.minimum/1000,average:s.qty?s.value*1000/s.qty:0})),debts:[...debts.values()],ledger:ledgerInventory({...data,transactions},'9999-12-31')};
}
function dueStatus(debt,today){
 if(debt.remaining<=0)return ['Lunas','ok'];
 if(!debt.tracked)return ['Belum ditautkan','muted'];
 if(!debt.tx.dueDate)return ['Belum ada tempo','muted'];
 const days=Math.round((Date.parse(debt.tx.dueDate)-Date.parse(today))/86400000);
 return days<0?['Terlambat '+(-days)+' hari','danger']:days===0?['Jatuh tempo hari ini','danger']:days<=7?['Jatuh tempo '+days+' hari lagi','warn']:['Belum jatuh tempo','ok'];
}
g.ManFinV3=Object.freeze({rebuild,ledgerInventory,dueStatus,sale,purchase,returns,credit,settlements});
})(globalThis);
