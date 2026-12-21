import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getPublicCategory } from '@/lib/data/catalog';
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
  return <CategoryPageClient key={category.id} slug={category.slug} />;
}
