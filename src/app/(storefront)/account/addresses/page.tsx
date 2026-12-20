// src/app/(storefront)/account/addresses/page.tsx
// Customer addresses management page

'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  MapPin,
  Plus,
  Edit,
  Trash2,
  CheckCircle2,
  ArrowLeft,
  AlertCircle,
} from 'lucide-react';
import { Button } from '@/components/atoms/button';
import { useAuth } from '@/lib/auth-store';

import type { Address } from '@/lib/auth-store';

export default function AddressesPage() {
  const router = useRouter();
  const { user, fetchMe } = useAuth();
  
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [loading, setLoading] = useState(true);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [addressToDelete, setAddressToDelete] = useState<Address | null>(null);

  useEffect(() => {
    if (user?.addresses) {
      setAddresses(user.addresses);
    }
    setLoading(false);
  }, [user]);

  const handleSetDefault = async (addressId: string) => {
    try {
      // Update all addresses to non-default
      const updatedAddresses = addresses.map(addr => ({
        ...addr,
        isDefault: addr.id === addressId,
      }));
      
      
      
      // Call API to update
      const response = await fetch(`/api/account/addresses/${addressId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isDefault: true }),
      });

      if (!response.ok) throw new Error('Failed to set default address');
      setAddresses(updatedAddresses);
      await fetchMe();
    } catch (error) {
      console.error('Error setting default address:', error);
      alert('Default ünvan təyin edilərkən xəta baş verdi');
    }
  };

  const handleDelete = (address: Address) => {
    setAddressToDelete(address);
    setShowDeleteConfirm(true);
  };

  const confirmDelete = async () => {
    if (!addressToDelete) return;

    try {
      const response = await fetch(`/api/account/addresses/${addressToDelete.id}`, {
        method: 'DELETE',
      });

      if (!response.ok) throw new Error('Failed to delete address');

      setAddresses(addresses.filter(a => a.id !== addressToDelete.id));
      setShowDeleteConfirm(false);
      setAddressToDelete(null);
      await fetchMe();
    } catch (error) {
      console.error('Error deleting address:', error);
      alert('Ünvan silinərkən xəta baş verdi');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-emerald-600"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-store-tint via-white to-teal-50 py-8 px-4">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <Link
            href="/account"
            className="inline-flex items-center gap-2 text-slate-600 hover:text-slate-900 mb-4 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Hesaba qayıt
          </Link>
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-slate-900 mb-2">Ünvanlarım</h1>
              <p className="text-slate-600">Çatdırılma ünvanlarınızı idarə edin</p>
            </div>
            <Button
              variant="primary"
              leftIcon={<Plus className="w-4 h-4" />}
              onClick={() => router.push('/account/addresses/new')}
            >
              Yeni Ünvan
            </Button>
          </div>
        </div>

        {/* Addresses List */}
        <div className="space-y-4">
          {addresses.length === 0 ? (
            <div className="bg-store-surface rounded-3xl shadow-xl shadow-slate-200/50 p-12 border border-ui-line text-center">
              <MapPin className="w-16 h-16 text-slate-300 mx-auto mb-4" />
              <h2 className="text-xl font-bold text-slate-900 mb-2">Ünvan yoxdur</h2>
              <p className="text-slate-600 mb-6">Hələ ünvan əlavə etməmisiniz</p>
              <Button
                variant="primary"
                leftIcon={<Plus className="w-4 h-4" />}
                onClick={() => router.push('/account/addresses/new')}
              >
                İlk Ünvanı Əlavə Et
              </Button>
            </div>
          ) : (
            addresses.map((address) => (
              <div
                key={address.id}
                className="bg-store-surface rounded-2xl shadow-lg shadow-slate-200/50 p-6 border border-ui-line"
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-3">
                      <div className="w-12 h-12 bg-emerald-100 rounded-xl flex items-center justify-center">
                        <MapPin className="w-6 h-6 text-emerald-600" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-semibold text-slate-900">{address.label}</h3>
                          {address.isDefault && (
                            <span className="px-2 py-0.5 bg-emerald-100 text-emerald-700 rounded-full text-xs font-medium flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" />
                              Default
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-slate-600">{address.type}</p>
                      </div>
                    </div>
                    
                    <div className="space-y-1 text-sm text-slate-700">
                      <p className="font-medium">{user?.name}</p>
                      <p>{address.phone}</p>
                      <p>
                        {address.city}, {address.district && `${address.district}, `}
                        {address.fullAddress || [address.street, address.building, address.apartment].filter(Boolean).join(', ')}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2">
                    {!address.isDefault && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleSetDefault(address.id)}
                      >
                        Default et
                      </Button>
                    )}
                    <div className="flex gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        iconOnly
                        onClick={() => router.push(`/account/addresses/${address.id}/edit`)}
                      >
                        <Edit className="w-4 h-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        iconOnly
                        onClick={() => handleDelete(address)}
                      >
                        <Trash2 className="w-4 h-4 text-red-600" />
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Delete Confirmation Modal */}
        {showDeleteConfirm && addressToDelete && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-store-surface rounded-2xl p-6 max-w-md w-full shadow-xl">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 bg-red-100 rounded-full flex items-center justify-center">
                  <AlertCircle className="w-5 h-5 text-red-600" />
                </div>
                <h3 className="text-lg font-bold text-slate-900">Ünvanı silmək istədiyinizə əminsiniz?</h3>
              </div>
              <p className="text-slate-600 mb-6">
                {addressToDelete.label} ünvanı silinəcək. Bu əməliyyat geri qaytarıla bilməz.
              </p>
              <div className="flex gap-3">
                <Button
                  variant="secondary"
                  onClick={() => {
                    setShowDeleteConfirm(false);
                    setAddressToDelete(null);
                  }}
                  fullWidth
                >
                  Ləğv et
                </Button>
                <Button
                  variant="danger"
                  onClick={confirmDelete}
                  fullWidth
                >
                  Sil
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
