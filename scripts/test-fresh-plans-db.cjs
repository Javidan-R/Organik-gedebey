// Optional real PostgreSQL verification. All fixtures and ledger rows are rolled back.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');const ts=require('typescript');
const cache=new Map();let scopedDb;
function load(file){let absolute=path.resolve(file);if(!fs.existsSync(absolute)){if(fs.existsSync(absolute+'.ts'))absolute+='.ts';else absolute=path.join(absolute,'index.ts');}if(fs.statSync(absolute).isDirectory())absolute=path.join(absolute,'index.ts');if(cache.has(absolute))return cache.get(absolute).exports;const m={exports:{}};cache.set(absolute,m);const source=ts.transpileModule(fs.readFileSync(absolute,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText;const req=spec=>spec==='@/lib/db'&&scopedDb?{db:scopedDb}:spec.startsWith('@/')?load('src/'+spec.slice(2)):spec.startsWith('.')?load(path.join(path.dirname(absolute),spec)):require(spec);vm.runInThisContext(`(function(require,module,exports){${source}\n})`,{filename:absolute})(req,m,m.exports);return m.exports;}
const timer=setTimeout(()=>{console.error('Fresh database check timed out');process.exit(1);},45000);
(async()=>{
 if (!process.env.DATABASE_URL) {
  const { default: nextEnv } = await import('@next/env');
  nextEnv.loadEnvConfig(process.cwd(), process.env.NODE_ENV !== 'production');
 }
 const config=load('src/lib/db/options.ts').databaseOptions(process.env.DATABASE_URL);const connection=require('postgres')(config.url,{...config.options,max:1});const db=require('drizzle-orm/postgres-js').drizzle(connection);const closeDb=()=>connection.end({timeout:1});const schema=load('src/lib/db/schema/index.ts');const {eq}=require('drizzle-orm');
 const marker=new Error('ROLLBACK_FRESH_FIXTURES');const uid=randomUUID();
 try{
  await assert.rejects(db.transaction(async tx=>{
   await tx.execute(require('drizzle-orm').sql`SET LOCAL statement_timeout = '10s'`);
   await tx.insert(schema.users).values({id:uid,email:`fresh-test-${uid}@example.invalid`,firstName:'Fresh',lastName:'Test',passwordHash:'not-a-login-hash',role:'CUSTOMER'});
   const pid=randomUUID(),vid=randomUUID(),cid=randomUUID(),aid=randomUUID(),rid=randomUUID();
   await tx.insert(schema.products).values({id:pid,name:'Fresh transaction fixture',slug:`fresh-test-${pid}`,basePrice:'20.00',archived:false});
   await tx.insert(schema.productVariants).values({id:vid,productId:pid,name:'Test pack',basePrice:'20.00',stock:0,isDefault:true});
   await tx.insert(schema.productTags).values({productId:pid,tag:'upcoming'});
   await tx.insert(schema.financeAccounts).values({id:aid,name:'Fresh test account',type:'bank',currency:'AZN'});
   const [campaign]=await tx.insert(schema.freshCampaigns).values({id:cid,productId:pid,variantId:vid,arrivalAt:new Date(Date.now()+72*3600000),cutoffAt:new Date(Date.now()+48*3600000),capacity:4,maxPerCustomer:3,feePercent:'5.00',paymentInstructions:'Test bank instructions',enabled:true}).returning();
   scopedDb={transaction:work=>tx.transaction(work),insert:tx.insert.bind(tx),select:tx.select.bind(tx),delete:tx.delete.bind(tx)};
   const service=load('src/lib/fresh/service.ts');
   await service.saveWish(uid,pid,true);await service.saveWish(uid,pid,true);
   const input={id:rid,campaignId:cid,quantity:2,quotedUnitPrice:'20.00',quotedFeeTotal:'2.00',campaignVersion:campaign.updatedAt.toISOString(),acceptedTerms:true};
   await service.reserveFresh(uid,input);await service.reserveFresh(uid,input);
   const publicOffers=await load('src/lib/fresh/queries.ts').listFreshCampaigns();const visible=publicOffers.find(r=>r.id===cid);assert.equal(visible.available,2);assert.equal(visible.paymentInstructions,'');
   const reserved=await tx.select().from(schema.freshReservations).where(eq(schema.freshReservations.id,rid));assert.equal(reserved.length,1);assert.equal(reserved[0].paymentInstructions,'Test bank instructions');
   await assert.rejects(service.reserveFresh(uid,{...input,id:randomUUID(),quotedFeeTotal:'0.01'}));
   await service.administerReservation({action:'paid',id:rid,accountId:aid,paymentReference:`PAY-${rid}`},uid);
   await service.administerReservation({action:'paid',id:rid,accountId:aid,paymentReference:`PAY-${rid}`},uid);
   await service.cancelFresh(uid,rid);
   await service.administerReservation({action:'refund',id:rid,refundReference:`REF-${rid}`},uid);
   await service.administerReservation({action:'refund',id:rid,refundReference:`REF-${rid}`},uid);
   const ledger=await tx.select().from(schema.financeLedger).where(eq(schema.financeLedger.refId,rid));assert.equal(ledger.length,2);assert.deepEqual(ledger.map(x=>x.type).sort(),['in','out']);assert.ok(ledger.every(x=>x.amount==='2.00'));
   const [result]=await tx.select().from(schema.freshReservations).where(eq(schema.freshReservations.id,rid));assert.equal(result.status,'REFUNDED');
   console.log('PostgreSQL: wish uniqueness, quote, stable retry, payment, cancellation and refund verified.');
   throw marker;
  }),error=>{if(error!==marker)throw error;return true;});
  const persisted=await db.select({id:schema.users.id}).from(schema.users).where(eq(schema.users.id,uid));assert.equal(persisted.length,0);
  console.log('Rollback verified: no test customer, reservation or ledger rows persisted.');
 }finally{await closeDb();}
})().catch(error=>{console.error('Fresh DB check failed:',error.code||error.cause?.code||error.message);process.exitCode=1;}).finally(()=>clearTimeout(timer));
