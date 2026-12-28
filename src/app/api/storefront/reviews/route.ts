import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { basketReviews, baskets, users } from '@/lib/db/schema';
import { and, desc, eq, sql } from 'drizzle-orm';
import { visibleBaskets } from '@/lib/data/baskets';

export async function GET() {
  try {
    const visible = and(eq(basketReviews.isApproved, true), visibleBaskets);
    const [[summary], rows] = await Promise.all([
      db.select({ count: sql<number>`count(*)`, average: sql<string>`coalesce(avg(${basketReviews.rating}), 0)` }).from(basketReviews).innerJoin(baskets, eq(basketReviews.basketId, baskets.id)).where(visible),
      db.select({ id: basketReviews.id, rating: basketReviews.rating, comment: basketReviews.comment, createdAt: basketReviews.createdAt, firstName: users.firstName, lastName: users.lastName, basketName: baskets.name }).from(basketReviews).innerJoin(baskets, eq(basketReviews.basketId, baskets.id)).leftJoin(users, eq(basketReviews.userId, users.id)).where(visible).orderBy(desc(basketReviews.createdAt)).limit(4),
    ]);
    return NextResponse.json({ count: Number(summary?.count ?? 0), average: Number(summary?.average ?? 0), reviews: rows.map(row => ({ id: row.id, rating: row.rating, comment: row.comment, createdAt: row.createdAt, basketName: row.basketName, author: row.firstName ? `${row.firstName} ${row.lastName?.slice(0, 1) ?? ''}.`.trim() : 'Müştəri' })) }, { headers: { 'Cache-Control': 'public, max-age=30, stale-while-revalidate=60' } });
  } catch { return NextResponse.json({ error: 'Rəyləri yükləmək mümkün olmadı' }, { status: 503, headers: { 'Cache-Control': 'no-store' } }); }
}
