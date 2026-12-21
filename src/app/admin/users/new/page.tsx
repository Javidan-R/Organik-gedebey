// src/app/admin/users/new/page.tsx
// Admin new user creation page

'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, User, Mail, Phone, Shield, Save, AlertCircle } from 'lucide-react';
import { adminFetch } from '@/lib/fetch-admin';
import { useAdminAuth } from '@/hooks/useAdminAuth';
import { assignableRoles, ROLE_LABELS, STAFF_LOGIN_ROLES } from '@/lib/auth/staff-roles';
import { adminPasswordSchema, passwordSchema } from '@/lib/auth/schemas';
import { Input } from '@/components/atoms/input';
import { Button } from '@/components/atoms/button';

export default function NewUserPage() {
  const router = useRouter();
  const { user } = useAdminAuth();
  const roles = assignableRoles(user?.role ?? '');
  
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    firstName: '',
    lastName: '',
    phone: '',
    role: 'CUSTOMER',
    isActive: true,
  });
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleChange = (field: string, value: string | boolean) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const validateForm = (): boolean => {
    if (!formData.email || !formData.password || !formData.firstName || !formData.lastName) {
      setError('Bütün məcburi sahələri doldurun');
      return false;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(formData.email)) {
      setError('Etibarlı email daxil edin');
      return false;
    }

    const staff = STAFF_LOGIN_ROLES.some(role => role === formData.role);
    const password = (staff ? adminPasswordSchema : passwordSchema).safeParse(formData.password);
    if (!password.success) {
      setError(password.error.issues[0].message);
      return false;
    }
    if (formData.phone && !/^\+?[0-9]{10,15}$/.test(formData.phone)) {
      setError('Etibarlı telefon nömrəsi daxil edin');
      return false;
    }

    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!roles.some(role => role === formData.role) || !validateForm()) {
      return;
    }

    setIsSubmitting(true);

    try {
      await adminFetch('/api/admin/users', { method: 'POST', body: formData });
      router.push('/admin/users');
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : 'Xəta baş verdi. Zəhmət olmasa yenidən cəhd edin.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (user && roles.length === 0) return <p role="alert">İstifadəçi yaratmaq üçün icazəniz yoxdur.</p>;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Link href="/admin/users">
          <Button variant="ghost" size="sm" iconOnly>
            <ArrowLeft className="w-5 h-5" />
          </Button>
        </Link>
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Yeni İstifadəçi</h1>
          <p className="text-slate-600">Yeni istifadəçi yaradın</p>
        </div>
      </div>

      {/* Form */}
      <div className="bg-ui-surface rounded-ui shadow-lg shadow-slate-200/50 p-8 border border-ui-line max-w-2xl">
        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
            <p className="text-sm text-red-700">{error}</p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Ad"
              type="text"
              name="firstName"
              placeholder="Ad"
              value={formData.firstName}
              onChange={(value) => handleChange('firstName', value)}
              icon={<User className="w-5 h-5" />}
              iconPosition="left"
              required
              disabled={isSubmitting}
            />
            <Input
              label="Soyad"
              type="text"
              name="lastName"
              placeholder="Soyad"
              value={formData.lastName}
              onChange={(value) => handleChange('lastName', value)}
              icon={<User className="w-5 h-5" />}
              iconPosition="left"
              required
              disabled={isSubmitting}
            />
          </div>

          <Input
            label="Email"
            type="email"
            name="email"
            placeholder="nümunə@email.com"
            value={formData.email}
            onChange={(value) => handleChange('email', value)}
            icon={<Mail className="w-5 h-5" />}
            iconPosition="left"
            required
            disabled={isSubmitting}
          />

          <Input
            label="Telefon (ixtiyari)"
            type="tel"
            name="phone"
            placeholder="+994 XX XXX XX XX"
            value={formData.phone}
            onChange={(value) => handleChange('phone', value)}
            icon={<Phone className="w-5 h-5" />}
            iconPosition="left"
            disabled={isSubmitting}
          />

          <div className="relative">
            <Input
              label="Şifrə"
              type={showPassword ? 'text' : 'password'}
              name="password"
              placeholder="••••••••"
              value={formData.password}
              onChange={(value) => handleChange('password', value)}
              icon={<Shield className="w-5 h-5" />}
              iconPosition="left"
              required
              disabled={isSubmitting}
              helper="Ən az 6 simvol"
              containerClassName="mb-0"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-4 top-[38px] text-slate-400 hover:text-slate-600 transition-colors"
              disabled={isSubmitting}
            >
              {showPassword ? '🙈' : '👁️'}
            </button>
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-2">Rol</label>
            <select
              value={formData.role}
              onChange={(e) => handleChange('role', e.target.value)}
              className="w-full px-4 py-3 rounded-ui-sm border-2 border-slate-300 bg-ui-surface text-ui-ink focus:outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-200/70 transition-all"
              disabled={isSubmitting}
            >
              {roles.map(role => <option key={role} value={role}>{ROLE_LABELS[role]}</option>)}
            </select>
          </div>

          <div className="flex items-center gap-3 pt-2">
            <input
              type="checkbox"
              id="isActive"
              checked={formData.isActive}
              onChange={(e) => handleChange('isActive', e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              disabled={isSubmitting}
            />
            <label htmlFor="isActive" className="text-sm text-slate-700">
              Aktiv hesab
            </label>
          </div>

          <div className="flex gap-3 pt-4 border-t border-slate-100">
            <Button
              variant="secondary"
              onClick={() => router.push('/admin/users')}
              disabled={isSubmitting}
            >
              Ləğv et
            </Button>
            <Button
              type="submit"
              variant="primary"
              leftIcon={<Save className="w-4 h-4" />}
              loading={isSubmitting}
              loadingText="Yaradılır..."
              disabled={isSubmitting}
            >
              Yarat
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
