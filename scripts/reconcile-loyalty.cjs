const { loadEnvConfig } = require('@next/env');
const postgres = require('postgres');
loadEnvConfig(process.cwd(), process.env.NODE_ENV !== 'production');
const sql = postgres(process.env.DATABASE_URL, { max: 1, connect_timeout: 8 });
async function reconcile() {
  try {
    const count = await sql.begin(async tx => {
      await tx`select pg_advisory_xact_lock(79300423)`;
      const rows = await tx`select o.id, o.user_id, o.order_number, round(o.total * 5)::int as reward from orders o where o.status='DELIVERED' and o.payment_status='PAID' and o.user_id is not null and not exists(select 1 from bonus_transactions b where b.order_id=o.id and b.kind='EARN') order by o.id for update of o`;
      let credited = 0;
      for (const row of rows) {
        const [existing] = await tx`select id from bonus_transactions where order_id=${row.id} and kind='EARN' limit 1`;
        if (existing || row.reward <= 0) continue;
        const [profile] = await tx`update users set bonus_balance=bonus_balance+${row.reward} where id=${row.user_id} returning bonus_balance`;
        if (!profile) continue;
        await tx`insert into bonus_transactions(user_id,order_id,kind,amount,balance_after,note) values(${row.user_id},${row.id},'EARN',${row.reward},${profile.bonus_balance},${'Sifariş #' + row.order_number + ' — əvvəlki bonus bərpa edildi'})`;
        credited++;
      }
      return credited;
    });
    console.log(`Missing paid-order bonus credits restored: ${count}`);
  } finally { await sql.end({ timeout: 2 }); }
}
reconcile().catch(error => { console.error('Bonus reconciliation failed:', error.code || error.name); process.exitCode = 1; });
