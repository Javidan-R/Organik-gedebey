// src/app/(storefront)/account/addresses/page.tsx
// Customer addresses management page

'use client';

import { useState } from 'react';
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
  const { user, fetchMe, loading } = useAuth();
  
  const addresses = [...(user?.addresses ?? [])].sort((a, b) => Number(b.isDefault) - Number(a.isDefault));
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [addressToDelete, setAddressToDelete] = useState<Address | null>(null);

  const handleSetDefault = async (addressId: string) => {
    if (pendingId) return;
    setPendingId(addressId);
    setFeedback('');
    try {
      // Call API to update
      const response = await fetch(`/api/account/addresses/${addressId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isDefault: true }),
      });

      if (!response.ok) throw new Error('Failed to set default address');
      await fetchMe();
    } catch (error) {
      console.error('Error setting default address:', error);
      setFeedback('Əsas ünvan seçilmədi. Yenidən cəhd edin.');
    } finally { setPendingId(null); }
  };

  const handleDelete = (address: Address) => {
    setAddressToDelete(address);
    setShowDeleteConfirm(true);
  };

  const confirmDelete = async () => {
    if (!addressToDelete || pendingId) return;
    setPendingId(addressToDelete.id);
    setFeedback('');

    try {
      const response = await fetch(`/api/account/addresses/${addressToDelete.id}`, {
        method: 'DELETE',
      });

      if (!response.ok) throw new Error('Failed to delete address');

      setShowDeleteConfirm(false);
      setAddressToDelete(null);
      await fetchMe();
    } catch (error) {
      console.error('Error deleting address:', error);
      setFeedback('Ünvan silinmədi. Yenidən cəhd edin.');
    } finally { setPendingId(null); }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-emerald-600"></div>
      </div>
    );
  }

  return (
    <div className="min-w-0 rounded-2xl bg-store-tint py-4 px-3 sm:p-6">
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
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 mb-2">Ünvanlarım</h1>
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

        <p className="mb-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">Əsas ünvanınız növbəti sifarişdə avtomatik seçilir. Adi çatdırılma pulsuzdur.</p>
        {feedback && <p role="alert" className="mb-3 rounded-xl bg-red-50 p-3 text-sm text-red-800">{feedback}</p>}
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
                className="bg-store-surface rounded-2xl shadow-lg shadow-slate-200/50 p-3 sm:p-6 border border-ui-line"
              >
                <div className="flex flex-col sm:flex-row items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 break-words">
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
                              Əsas ünvan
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

                  <div className="flex w-full flex-wrap gap-2 sm:w-auto sm:flex-col">
                    {!address.isDefault && (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={pendingId !== null}
                        onClick={() => handleSetDefault(address.id)}
                      >
                        Əsas ünvan et
                      </Button>
                    )}
                    <div className="flex gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        iconOnly
                        aria-label="Ünvanı redaktə et"
                        onClick={() => router.push(`/account/addresses/${address.id}/edit`)}
                      >
                        <Edit className="w-4 h-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        iconOnly
                        aria-label="Ünvanı sil"
                        disabled={pendingId !== null}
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
                  disabled={pendingId !== null}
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
