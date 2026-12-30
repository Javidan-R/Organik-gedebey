import { and, eq, sql } from 'drizzle-orm';
import { bonusTransactions, orders, users } from '@/lib/db/schema';
import type { Transaction } from '@/lib/db';
import { bonusEarnQepik, BONUS_EARN_PERCENT } from '@/lib/commerce/bonus';
import { computePointsFromOrderTotal } from '@/lib/loyalty';

/** Lock the order first and credit a paid, fulfilled order exactly once. */
export async function creditOrderRewards(tx: Transaction, orderId: string) {
  const [order] = await tx.select({ id: orders.id, userId: orders.userId, total: orders.total, number: orders.orderNumber, status: orders.status, paymentStatus: orders.paymentStatus }).from(orders).where(eq(orders.id, orderId)).for('update');
  if (!order?.userId || order.status !== 'DELIVERED' || order.paymentStatus !== 'PAID') return false;
  const [existing] = await tx.select({ id: bonusTransactions.id }).from(bonusTransactions).where(and(eq(bonusTransactions.orderId, orderId), eq(bonusTransactions.kind, 'EARN'))).limit(1);
  if (existing) return false;
  const amount = bonusEarnQepik(Number(order.total));
  const points = computePointsFromOrderTotal(Number(order.total));
  if (!amount && !points) return false;
  const [profile] = await tx.update(users).set({ bonusBalance: sql`${users.bonusBalance} + ${amount}`, loyaltyPoints: sql`coalesce(${users.loyaltyPoints}, 0) + ${points}` }).where(eq(users.id, order.userId)).returning({ balance: users.bonusBalance });
  if (!profile) return false;
  await tx.insert(bonusTransactions).values({ userId: order.userId, orderId, kind: 'EARN', amount, balanceAfter: profile.balance, note: `Sifariş #${order.number} — ${BONUS_EARN_PERCENT}% bonus, ${points} xal` });
  return true;
}
