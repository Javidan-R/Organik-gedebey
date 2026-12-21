const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const ts = require('typescript');
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const names = ['freshCampaigns','freshReservations','freshWishes','products','productVariants','productTags','financeAccounts','financeLedger','orders','orderItems','users'];
const tables = Object.fromEntries(names.map(name => [name, new Proxy({ _table: name }, { get(t, k) { return k === '_table' ? name : { _column: true, table: name, key: k }; } })]));
const value = (x, row) => x?._column ? row[x.table]?.[x.key] : x?._table ? row[x._table] : x;
const eq = (a,b) => row => value(a,row) === value(b,row);
const and = (...predicates) => row => predicates.filter(Boolean).every(p => p(row));
let rows, identity, csrfValid, locks, queue = Promise.resolve();
function query(selection) {
  let source, joins = [], predicate = () => true, take = Infinity, skip = 0;
  const q = {
    from(t) { source = t._table; return q; },
    innerJoin(t, on) { joins.push({ name: t._table, on }); return q; },
    where(p) { predicate = p ?? predicate; return q; }, limit(n) { take=n; return q; }, offset(n) { skip=n; return q; },
    orderBy() { return q; }, for() { locks.push(source); return q; },
    then(resolve,reject) { try {
      let result = rows[source].map(row => ({ [source]: row }));
      for (const join of joins) result = result.flatMap(row => rows[join.name].map(other => ({ ...row, [join.name]: other })).filter(join.on));
      result=result.filter(predicate).slice(skip,skip+take);
      return Promise.resolve(result.map(row => selection ? Object.fromEntries(Object.entries(selection).map(([key, spec]) => [key,value(spec,row)])) : joins.length ? row : row[source])).then(resolve,reject);
    } catch(e) { return Promise.reject(e).then(resolve,reject); } },
  }; return q;
}
const db = {
  select: query,
  execute: async () => { locks.push('reservation-id'); },
  insert(table) { return { values(input) {
    let ignoreConflict=false, done;
    const execute=()=>{
      if(done) return done;
      done=[];
      for(const item of Array.isArray(input)?input:[input]) {
        if(table._table==='freshWishes' && rows.freshWishes.some(r=>r.userId===item.userId&&r.productId===item.productId)) { if(ignoreConflict)continue; throw Object.assign(new Error('duplicate'),{code:'23505'}); }
        if (table._table==='freshReservations' && rows.freshReservations.some(r=>r.id===item.id)) throw Object.assign(new Error('duplicate'),{code:'23505'});
        const row={ id:id(1000+rows[table._table].length), status:'AWAITING_PAYMENT', createdAt:new Date(), updatedAt:new Date(), accountId:null, paymentReference:null, ...item };
        rows[table._table].push(row); done.push(row);
      } return done;
    };
    const q={onConflictDoNothing(){ignoreConflict=true;return q;},returning:async()=>execute(),then:(a,b)=>Promise.resolve().then(execute).then(a,b)};return q;
  } }; },
  update(table) { return { set(values) { let p=()=>true, done; const execute=()=>{ if(done)return done;done=rows[table._table].filter(r=>p({[table._table]:r}));for(const row of done)Object.assign(row,values);return done; };const q={where(x){p=x;return q;},returning:async()=>execute(),then:(a,b)=>Promise.resolve().then(execute).then(a,b)};return q; } }; },
  delete(table){return{where(p){rows[table._table]=rows[table._table].filter(row=>!p({[table._table]:row}));return Promise.resolve();}};},
  transaction(work) { const run=queue.then(async()=>{const snapshot=structuredClone(rows);try{return await work(db);}catch(e){rows=snapshot;throw e;}});queue=run.catch(()=>{});return run; },
};
class AuthError extends Error { constructor(message,status=401){super(message);this.status=status;} }
const mocks={
  '@/lib/db':{db}, '@/lib/db/schema':tables,
  'drizzle-orm':{eq,and,inArray:(col,items)=>r=>items.includes(value(col,r)),sql:()=>()=>true,desc:x=>x},
  '@/lib/auth':{AuthError,requireAuth:async(_req,roles)=>{if(!identity)throw new AuthError('Daxil olun');if(roles&&!roles.includes(identity.role))throw new AuthError('İcazə yoxdur',403);return{user:identity};}},
  '@/lib/csrf':{requireCsrf:async()=>{if(!csrfValid)throw new AuthError('CSRF',403);}},
  '@/lib/logger':{logger:{error(){}}},
  '@/lib/fresh/queries':{listFreshCampaigns:async()=>[]},
  'next/server':{NextResponse:{json:(body,{status=200}={})=>({body,status})}},
};
const cache=new Map();
function load(file){const p=path.resolve(file);if(cache.has(p))return cache.get(p).exports;const m={exports:{}};cache.set(p,m);const source=ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;const req=spec=>mocks[spec]??(spec.startsWith('@/')?load(`src/${spec.slice(2)}.ts`):spec.startsWith('.')?load(path.resolve(path.dirname(p),spec+'.ts')):require(spec));vm.runInThisContext(`(function(require,module,exports){${source}\n})`,{filename:p})(req,m,m.exports);return m.exports;}
const rules=load('src/lib/fresh/rules.ts'), contracts=load('src/lib/fresh/contracts.ts'), service=load('src/lib/fresh/service.ts');
const customer=load('src/app/api/fresh-plans/me/route.ts'), admin=load('src/app/api/admin/fresh-plans/route.ts');
const now=()=>new Date();
const hours=n=>new Date(Date.now()+n*3600000);
const request=body=>({json:async()=>body});
const reserve=(patch={})=>({id:id(20),campaignId:id(1),quantity:2,quotedUnitPrice:'20.00',quotedFeeTotal:'2.00',campaignVersion:rows.freshCampaigns[0].updatedAt.toISOString(),acceptedTerms:true,...patch});
beforeEach(()=>{
 rows=Object.fromEntries(names.map(n=>[n,[]]));locks=[];csrfValid=true;identity={id:id(5),role:'CUSTOMER'};
 rows.products=[{id:id(2),name:'Bal',slug:'bal',archived:false}];
 rows.productVariants=[{id:id(3),productId:id(2),name:'500 q',basePrice:'20.00'}];
 rows.productTags=[{productId:id(2),tag:'upcoming'}];
 rows.freshCampaigns=[{id:id(1),productId:id(2),variantId:id(3),arrivalAt:hours(72),cutoffAt:hours(48),capacity:4,maxPerCustomer:3,feePercent:'5.00',enabled:true,updatedAt:now(),paymentInstructions:'Bank transfer details'}];
 rows.financeAccounts=[{id:id(7),currency:'AZN',name:'Bank'}];
});
test('percentage quote uses cents and rounds once on the total',()=>{
 assert.deepEqual(rules.reservationQuote(20,5,2),{unitPrice:'20.00',feeTotal:'2.00',feeCents:200});
 assert.equal(rules.reservationQuote(0.33,5,3).feeTotal,'0.05');
 for(const args of [[20,0,1],[20,101,1],[-1,5,1],[20,5,1.5],[20,5,101],[NaN,5,1],[0.01,0.01,1]])assert.throws(()=>rules.reservationQuote(...args));
});
test('wish saving is owner-specific, idempotent, removable after arrival and never charges',async()=>{
 await service.saveWish(id(5),id(2),true);await service.saveWish(id(5),id(2),true);await service.saveWish(id(6),id(2),true);
 assert.equal(rows.freshWishes.length,2);rows.productTags=[];await service.saveWish(id(5),id(2),false);
 assert.equal(rows.freshWishes.length,1);assert.equal(rows.freshWishes[0].userId,id(6));assert.equal(rows.financeLedger.length,0);
 await assert.rejects(service.saveWish(id(5),id(2),true));
});
test('server snapshots price and percentage, replays requests once and creates no unpaid revenue',async()=>{
 await service.reserveFresh(id(5),reserve());await service.reserveFresh(id(5),reserve());
 assert.equal(rows.freshReservations.length,1);assert.equal(rows.freshReservations[0].feeTotal,'2.00');assert.equal(rows.financeLedger.length,0);
 assert.equal(rows.freshReservations[0].status,'AWAITING_PAYMENT');assert.ok(locks.includes('freshCampaigns'));
 assert.ok(rows.freshReservations[0].expiresAt<=hours(24));assert.equal(rows.freshWishes.length,1);
 await assert.rejects(service.reserveFresh(id(6),reserve()),e=>e.status===409);
});
test('the same reservation ID cannot be used across campaigns',async()=>{
 rows.freshCampaigns.push({...rows.freshCampaigns[0],id:id(9)});
 const results=await Promise.allSettled([service.reserveFresh(id(5),reserve()), service.reserveFresh(id(5),reserve({campaignId:id(9)}))]);
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
 assert.equal(results.filter(r=>r.status==='rejected' && r.reason.status===409).length,1);
 assert.equal(rows.freshReservations.length,1);
 assert.equal(locks.filter(x=>x==='reservation-id').length,2);
});
test('stale terms, forged prices, hidden products, wrong variants and missing upcoming tag reject without writes',async()=>{
 for(const input of [reserve({quotedFeeTotal:'0.01'}),reserve({quotedUnitPrice:'1.00'}),reserve({campaignVersion:hours(-1).toISOString()})])await assert.rejects(service.reserveFresh(id(5),input));
 rows.products[0].archived=true;await assert.rejects(service.reserveFresh(id(5),reserve()));rows.products[0].archived=false;
 rows.productVariants[0].productId=id(99);await assert.rejects(service.reserveFresh(id(5),reserve()));rows.productVariants[0].productId=id(2);
 rows.productTags=[];await assert.rejects(service.reserveFresh(id(5),reserve()));assert.equal(rows.freshReservations.length,0);
});
test('capacity and customer limits hold across parallel requests and expiry releases only unpaid places',async()=>{
 rows.freshCampaigns[0].capacity=3;
 const results=await Promise.allSettled([service.reserveFresh(id(5),reserve()),service.reserveFresh(id(6),reserve({id:id(21)}))]);
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(rows.freshReservations.length,1);
 await assert.rejects(service.reserveFresh(id(5),reserve({id:id(22)})));
 rows.freshReservations[0].expiresAt=hours(-1);await service.reserveFresh(id(6),reserve({id:id(23)}));
 assert.equal(rows.freshReservations.length,2);assert.equal(rules.committedQuantity(rows.freshReservations),2);
});
test('hold deadline is capped by cutoff and closed campaigns cannot accept reservations',async()=>{
 rows.freshCampaigns[0].cutoffAt=hours(1);const result=await service.reserveFresh(id(5),reserve());assert.equal(result.expiresAt.getTime(),rows.freshCampaigns[0].cutoffAt.getTime());
 rows.freshCampaigns[0].enabled=false;await assert.rejects(service.reserveFresh(id(6),reserve({id:id(22)})));
});
test('verified payment and full refund create exactly one ledger entry each on the original account',async()=>{
 await service.reserveFresh(id(5),reserve());
 const paid={action:'paid',id:id(20),accountId:id(7),paymentReference:'BANK-12345'};
 await service.administerReservation(paid,id(8));await service.administerReservation(paid,id(8));
 assert.equal(rows.financeLedger.length,1);assert.equal(rows.financeLedger[0].type,'in');assert.equal(rows.financeLedger[0].amount,'2.00');
 await service.cancelFresh(id(5),id(20));assert.equal(rows.freshReservations[0].status,'REFUND_PENDING');assert.equal(rules.committedQuantity(rows.freshReservations),0);
 const refund={action:'refund',id:id(20),refundReference:'REFUND-12345'};
 await service.administerReservation(refund,id(8));await service.administerReservation(refund,id(8));
 assert.equal(rows.financeLedger.length,2);assert.equal(rows.financeLedger[1].type,'out');assert.equal(rows.financeLedger[1].accountId,id(7));assert.equal(rows.financeLedger[1].amount,'2.00');
});
test('expired payments cannot confirm, foreign cancellation cannot change an owner record',async()=>{
 await service.reserveFresh(id(5),reserve());
 await assert.rejects(service.cancelFresh(id(6),id(20)),e=>e.status===404);
 rows.freshReservations[0].expiresAt=hours(-1);
 await assert.rejects(service.administerReservation({action:'paid',id:id(20),accountId:id(7),paymentReference:'BANK-12345'},id(8)),e=>e.status===409);
 assert.equal(rows.financeLedger.length,0);await service.cancelFresh(id(5),id(20));assert.equal(rows.freshReservations[0].status,'EXPIRED');
});
test('campaign edits preserve existing commitments and reject foreign variants or changed identity',async()=>{
 await service.reserveFresh(id(5),reserve());
 const input={id:id(1),productId:id(2),variantId:id(3),arrivalAt:hours(72).toISOString(),cutoffAt:hours(48).toISOString(),capacity:1,maxPerCustomer:3,feePercent:5,paymentInstructions:'Valid bank details',enabled:true,updatedAt:rows.freshCampaigns[0].updatedAt.toISOString()};
 await assert.rejects(service.saveCampaign(input));
 await assert.rejects(service.saveCampaign({...input,capacity:4,variantId:id(99)}));
 assert.equal(rows.freshCampaigns[0].capacity,4);
});
test('fulfillment requires a matching paid delivered order and cannot reuse already consumed quantities',async()=>{
 await service.reserveFresh(id(5),reserve());
 await service.administerReservation({action:'paid',id:id(20),accountId:id(7),paymentReference:'BANK-12345'},id(8));
 await service.administerReservation({action:'ready',id:id(20)},id(8));
 rows.orders=[{id:id(30),userId:id(5),status:'PENDING',paymentStatus:'UNPAID',createdAt:now()}];
 rows.orderItems=[{orderId:id(30),variantId:id(3),qty:2}];
 await assert.rejects(service.administerReservation({action:'fulfill',id:id(20),orderId:id(30)},id(8)));
 rows.orders[0].status='DELIVERED';rows.orders[0].paymentStatus='PAID';
 rows.orders[0].createdAt=hours(-1);await assert.rejects(service.administerReservation({action:'fulfill',id:id(20),orderId:id(30)},id(8)));rows.orders[0].createdAt=now();
 await service.administerReservation({action:'fulfill',id:id(20),orderId:id(30)},id(8));
 assert.equal(rows.freshReservations[0].status,'FULFILLED');assert.equal(rules.committedQuantity(rows.freshReservations),2);
 await assert.rejects(service.cancelFresh(id(5),id(20)));
 rows.freshCampaigns.push({...rows.freshCampaigns[0],id:id(40)});
 rows.freshReservations.push({...rows.freshReservations[0],id:id(41),campaignId:id(40),status:'READY',orderId:null});
 await assert.rejects(service.administerReservation({action:'fulfill',id:id(41),orderId:id(30)},id(8)));
});
test('customer API requires auth and CSRF; customer cannot invoke financial admin actions',async()=>{
 identity=null;assert.equal((await customer.POST(request({action:'wish',productId:id(2),saved:true}))).status,401);
 identity={id:id(5),role:'CUSTOMER'};csrfValid=false;assert.equal((await customer.POST(request({action:'wish',productId:id(2),saved:true}))).status,403);
 csrfValid=true;assert.equal((await admin.POST(request({action:'paid',id:id(20),accountId:id(7),paymentReference:'BANK-12345'}))).status,403);
 assert.equal((await customer.POST(request({action:'reserve',reservation:reserve({acceptedTerms:false})}))).status,400);
 assert.equal(rows.freshReservations.length,0);
});
test('contracts require bounded percentage, integral quantity, explicit acceptance and refund evidence',()=>{
 assert.equal(contracts.reservationSchema.safeParse(reserve()).success,true);
 assert.equal(contracts.reservationSchema.safeParse(reserve({quantity:1.5})).success,false);
 assert.equal(contracts.adminActionSchema.safeParse({action:'refund',id:id(20)}).success,false);
});
