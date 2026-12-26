import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getPublicCatalog, getPublicCategory } from '@/lib/data/catalog';
import { storefrontProductsPageSize } from '@/lib/data/catalog-client';
import CategoryPageClient from './CategoryPageClient';
import { categoryMetadata } from './metadata';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const category = await getPublicCategory((await params).slug);
  if (!category) notFound();
  return categoryMetadata(category);
}

export default async function CategoryPage({ params }: Props) {
  const category = await getPublicCategory((await params).slug);
  if (!category) notFound();
  const initialData = await getPublicCatalog({ categoryId: category.id, includeAllCategories: false, limit: storefrontProductsPageSize }).catch(() => undefined);
  return <CategoryPageClient key={category.id} categoryId={category.id} slug={category.slug} initialData={initialData} />;
}
