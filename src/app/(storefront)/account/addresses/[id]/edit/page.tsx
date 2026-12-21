import { AddressEditor } from '@/components/account/AddressEditor';
export default async function EditAddressPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <AddressEditor id={id}/>;
}
