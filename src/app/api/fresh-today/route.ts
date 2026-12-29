// src/app/api/fresh-today/route.ts
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { products } from "@/lib/db/schema";
import { visibleProducts } from "@/lib/db/product-visibility";
import { and, eq, gte, or, desc } from "drizzle-orm";
import { logger } from '@/lib/logger';

/* Yalnız ictimai storefront sahələri — costPrice, supplier, minStock,
   meta* və viewCount kimi daxili məlumatlar API-yə sızmamalıdır. */
const PUBLIC_PRODUCT_FIELDS = {
  id: products.id,
  name: products.name,
  slug: products.slug,
  description: products.description,
  shortDescription: products.shortDescription,
  video: products.video,
  benefits: products.benefits,
  usageTips: products.usageTips,
  allergens: products.allergens,
  storageNotes: products.storageNotes,
  basePrice: products.basePrice,
  discountType: products.discountType,
  discountValue: products.discountValue,
  discountStart: products.discountStart,
  discountEnd: products.discountEnd,
  unit: products.unit,
  grade: products.grade,
  originRegion: products.originRegion,
  isOrganic: products.isOrganic,
  isGlutenFree: products.isGlutenFree,
  isVegan: products.isVegan,
  caloriesPer100g: products.caloriesPer100g,
  proteinPer100g: products.proteinPer100g,
  carbsPer100g: products.carbsPer100g,
  fatPer100g: products.fatPer100g,
  isFeatured: products.isFeatured,
  isNewArrival: products.isNewArrival,
  arrivedAt: products.arrivedAt,
  freshLabel: products.freshLabel,
  isHot: products.isHot,
  upcomingTime: products.upcomingTime,
  flashDealStart: products.flashDealStart,
  flashDealEnd: products.flashDealEnd,
  createdAt: products.createdAt,
} as const;

export async function GET() {
  try {
    const now = new Date();
    const twoDaysAgo = new Date(now.getTime() - 48 * 60 * 60 * 1000);

    const list = await db
      .select(PUBLIC_PRODUCT_FIELDS)
      .from(products)
      .where(
        and(
          visibleProducts,
          or(
            eq(products.isNewArrival, true),
            gte(products.createdAt, twoDaysAgo)
          )
        )
      )
      .orderBy(desc(products.createdAt))
      .limit(100);

    return NextResponse.json({
      products: list,
      total: list.length
    }, { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' } });
  } catch (error) {
    logger.error("Fresh today error:", error);
    return NextResponse.json(
      { error: "Server xətası" },
      { status: 500 }
    );
  }
}
