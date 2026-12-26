// src/components/admin/CategoryFormModal.tsx
// Tam, qısaldılmamış, production-ready, react-hot-toast və atoms ilə

'use client';

import { useEffect, useState, useRef, useId } from 'react';
import { X, Upload, Image as ImageIcon, Loader2 } from 'lucide-react';
import Image from '@/components/StorefrontImage';
import { useForm, useWatch, type FieldPath, type FieldPathValue } from 'react-hook-form';
import { adminFetch } from '@/lib/fetch-admin';
import { createCategorySchema, updateCategorySchema } from '@/lib/validations/category';
import { classNames } from '@/lib/utils/classnames';
import { generateCategorySlug } from '@/lib/category-helpers';
import toast from 'react-hot-toast';
import { Input } from '@/components/atoms/input';
import { Textarea } from '@/components/atoms/textarea';
import { Button } from '@/components/atoms/button';
import { Switch } from '@/components/atoms/switch';
import { CategorySelect } from './CategorySelect';
import type { Category, CategoryCreateInput } from '@/types/category';

interface CategoryFormModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialData?: Category | null;
  onClose: () => void;
  onSave: (data: CategoryCreateInput) => Promise<void>;
} 

export function CategoryFormModal(props: CategoryFormModalProps) {
  if (!props.open) return null;
  return <CategoryForm key={props.initialData?.id ?? 'new'} {...props} />;
}

function CategoryForm({ mode, initialData, onClose, onSave }: CategoryFormModalProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    return () => { if (element.open) element.close(); };
  }, []);
  const formId = useId();
  const { control, setValue, handleSubmit, formState: { isSubmitting } } = useForm<CategoryCreateInput>({
    defaultValues: {
      name: '', slug: '', description: '', imageUrl: '', imageId: '', imageAlt: '',
      color: '#22C55E', icon: 'Folder', parentId: null, displayOrder: 0,
      isFeatured: false, isActive: true, metaTitle: '', metaDescription: '', metaKeywords: '',
      ...initialData,
    },
  });
  const formData = useWatch({ control });
  const [isUploading, setIsUploading] = useState(false);
  const [imageError, setImageError] = useState(false);
  const [slugLocked, setSlugLocked] = useState(true);
  const [allCategories, setAllCategories] = useState<Category[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const slug = slugLocked && mode === 'create' ? generateCategorySlug(formData.name ?? '') : formData.slug ?? '';

  // Ana kateqoriya seçimi üçün bütün aktiv kateqoriyalar
  useEffect(() => {
    let cancelled = false;
    adminFetch<{ items: Category[] }>('/api/admin/categories?limit=200&archived=false')
      .then((data) => { if (!cancelled) setAllCategories(data.items ?? []); })
      .catch(() => { /* seçim opsionaldır — modal işləməyə davam edir */ });
    return () => { cancelled = true; };
  }, []);

  // Özünü və öz nəslini (descendant) valideyn seçimi kimi göstərmə — cycle qarşısı
  const parentOptions = (() => {
    const byId = new Map(allCategories.map((c) => [c.id, c]));
    const isDescendantOf = (candidate: Category, rootId: string): boolean => {
      let cursor = candidate.parentId ?? null;
      for (let depth = 0; cursor && depth < 50; depth++) {
        if (cursor === rootId) return true;
        cursor = byId.get(cursor)?.parentId ?? null;
      }
      return false;
    };
    const depthOf = (c: Category): number => {
      let depth = 0;
      let cursor = c.parentId ?? null;
      for (let i = 0; cursor && i < 50; i++) {
        depth++;
        cursor = byId.get(cursor)?.parentId ?? null;
      }
      return depth;
    };
    return allCategories
      .filter((c) => !initialData?.id || (c.id !== initialData.id && !isDescendantOf(c, initialData.id)))
      .map((c) => ({
        ...c,
        name: `${'— '.repeat(depthOf(c))}${c.name}`,
      }));
  })();

  const handleChange = <K extends FieldPath<CategoryCreateInput>>(field: K, value: FieldPathValue<CategoryCreateInput, K>) => {
    setValue(field, value, { shouldDirty: true });
  };

  const handleImageUpload = async (file: File) => {
    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const data = await adminFetch<{ imageUrl: string; imageId: string }>('/api/admin/categories/upload', {
        method: 'POST', body: formData,
      });
      setImageError(false);
      handleChange('imageUrl', data.imageUrl);
      handleChange('imageId', data.imageId);
      handleChange('imageAlt', file.name.replace(/\.[^.]+$/, ''));
      toast.success('Şəkil yükləndi');
    } catch (error) {
      toast.error((error instanceof Error && error.message) || 'Şəkil yüklənərkən xəta');
    } finally {
      setIsUploading(false);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void handleImageUpload(file);
      e.target.value = '';
    }
  };

  const submit = handleSubmit(async values => {
    if (isUploading) return;
    const schema = mode === 'create' ? createCategorySchema : updateCategorySchema;
    const parsed = schema.safeParse({ ...values, slug: slug || undefined, imageUrl: values.imageUrl || null, imageId: values.imageId || null });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message || 'Kateqoriya məlumatlarını yoxlayın');
      return;
    }
    try {
      await onSave({ ...values, ...parsed.data, slug });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Kateqoriya saxlanmadı');
    }
  });

  return (
    <dialog ref={dialog} aria-labelledby={`${formId}-title`} aria-busy={isSubmitting || isUploading}
      onCancel={event => { event.preventDefault(); if (!isSubmitting && !isUploading) onClose(); }}
      className="m-auto w-[calc(100%_-_2rem)] max-w-2xl rounded-ui bg-ui-surface p-0 shadow-2xl backdrop:bg-black/55">
            <div className="flex max-h-[90dvh] flex-col overflow-hidden">
              {/* Header */}
              <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
                <div>
                  <h2 id={`${formId}-title`} className="text-lg font-bold text-slate-900">
                    {mode === 'create' ? 'Yeni kateqoriya' : 'Kateqoriyanı redaktə et'}
                  </h2>
                  <p className="text-sm text-slate-500">
                    {mode === 'create' ? 'Mağazaya yeni bölmə əlavə et' : 'Kateqoriya məlumatlarını yenilə'}
                  </p>
                </div>
                <button
                  onClick={onClose} disabled={isSubmitting || isUploading}
                  className="p-2 rounded-lg hover:bg-slate-100 transition"
                >
                  <X className="w-5 h-5 text-slate-500" />
                </button>
              </div>

              {/* Form */}
              <form id={formId} onSubmit={submit} className="flex-1 overflow-y-auto p-6">
                <div className="space-y-5">
                  {/* Image Upload */}
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-2">
                      Kateqoriya şəkli
                    </label>
                    <div className="flex items-center gap-4">
                      <div className="relative w-24 h-24 rounded-ui-sm border-2 border-dashed border-slate-300 overflow-hidden bg-ui-tint flex-shrink-0">
                        {isUploading ? (
                          <div className="w-full h-full flex items-center justify-center">
                            <Loader2 className="w-6 h-6 text-emerald-500 animate-spin" />
                          </div>
                        ) : formData.imageUrl && !imageError ? (
                          <Image
                            src={formData.imageUrl}
                            alt="Kateqoriya şəkli"
                            fill sizes="96px"
                            className="object-cover"
                            onError={() => setImageError(true)}
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-slate-300">
                            <ImageIcon className="w-8 h-8" />
                          </div>
                        )}
                      </div>
                      <div className="flex flex-col gap-2">
                        <Button
                          type="button"
                          variant="soft"
                          size="sm"
                          onClick={() => fileInputRef.current?.click()}
                          disabled={isUploading}
                          leftIcon={<Upload className="w-4 h-4" />}
                        >
                          {isUploading ? 'Yüklənir...' : 'Şəkil seç'}
                        </Button>
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/*"
                          onChange={handleFileSelect}
                          className="hidden"
                        />
                        {formData.imageUrl && (
                          <button
                            type="button"
                            onClick={() => { handleChange('imageUrl', ''); handleChange('imageId', ''); setImageError(false); }}
                            className="text-xs text-red-500 hover:text-red-600 text-left"
                          >
                            Şəkli sil
                          </button>
                        )}
                        <p className="text-xs text-slate-400">
                          JPG, PNG, WebP • maks 5MB
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Name */}
                  <Input
                    label="Kateqoriya adı"
                    name="name"
                    value={formData.name ?? ''}
                    onChange={(val) => handleChange('name', val)}
                    placeholder="Məs: Təzə tərəvəzlər"
                    required
                  />

                  {/* Slug */}
                  <div>
                    <label className="flex items-center justify-between text-sm font-medium text-slate-700 mb-1">
                      <span>Slug (URL)</span>
                      <button
                        type="button"
                        onClick={() => { if (slugLocked) handleChange('slug', slug); setSlugLocked(!slugLocked); }}
                        className="text-xs text-emerald-600 hover:text-emerald-700 font-medium"
                      >
                        {slugLocked ? '🔒 Avtomatik' : '🔓 Əl ilə'}
                      </button>
                    </label>
                    <div className="flex items-center gap-2">
                      <span className="text-sm text-slate-400">/category/</span>
                      <input
                        type="text"
                        value={slug}
                        onChange={(e) => handleChange('slug', e.target.value)}
                        disabled={slugLocked}
                        className={classNames(
                          'flex-1 px-4 py-2.5 rounded-xl border border-slate-200 focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100 outline-none transition',
                          slugLocked && 'bg-slate-50 text-slate-500'
                        )}
                        required
                      />
                    </div>
                    <p className="text-xs text-slate-400 mt-1">URL dostu olmalıdır, yalnız hərf və tire</p>
                  </div>

                  {/* Description */}
                  <Textarea
                    label="Təsvir"
                    name="description"
                    value={formData.description || ''}
                    onChange={(e) => handleChange('description', e.target.value)}
                    rows={3}
                    placeholder="Kateqoriya haqqında qısa məlumat"
                  />

                  {/* Parent category — alt bölmə yaratmaq üçün */}
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">
                      Ana kateqoriya
                    </label>
                    <CategorySelect
                      categories={parentOptions}
                      value={formData.parentId ?? null}
                      onChange={(id) => handleChange('parentId', id)}
                      placeholder="Yoxdur — ən üst səviyyə"
                    />
                    <p className="text-xs text-slate-400 mt-1">
                      Seçsəniz bu kateqoriya alt bölmə olur və ağacda bir səviyyə aşağı düşür.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    {/* Color */}
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">
                        Rəng
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={formData.color || '#22C55E'}
                          onChange={(e) => handleChange('color', e.target.value)}
                          className="w-10 h-10 rounded-xl border border-ui-line cursor-pointer"
                        />
                        <Input
                          name="color"
                          value={formData.color || ''}
                          onChange={(val) => handleChange('color', val)}
                          placeholder="#22C55E"
                          className="flex-1"
                        />
                      </div>
                    </div>

                    {/* Display Order */}
                    <Input
                      label="Sıra nömrəsi"
                      name="displayOrder"
                      type="number"
                      value={formData.displayOrder || 0}
                      onChange={(val) => handleChange('displayOrder', Number(val))}
                      min={0}
                    />

                    {/* Icon */}
                    <Input
                      label="İkon"
                      name="icon"
                      value={formData.icon || ''}
                      onChange={(val) => handleChange('icon', val)}
                      placeholder="Folder"
                      helper="Lucide ikon adı (istəyə görə)"
                    />
                  </div>

                  {/* Checkboxes */}
                  <div className="flex flex-wrap gap-4">
                    <Switch
                      label="Önə çıxan"
                      checked={formData.isFeatured || false}
                      onChange={(checked) => handleChange('isFeatured', checked)}
                    />
                    <Switch
                      label="Aktiv"
                      checked={formData.isActive ?? true}
                      onChange={(checked) => handleChange('isActive', checked)}
                    />
                  </div>

                  {/* SEO */}
                  <details className="border-t border-slate-100 pt-4">
                    <summary className="text-sm font-medium text-slate-700 cursor-pointer">
                      SEO məlumatları
                    </summary>
                    <div className="space-y-3 mt-3">
                      <Input
                        label="Meta başlıq"
                        name="metaTitle"
                        value={formData.metaTitle || ''}
                        onChange={(val) => handleChange('metaTitle', val)}
                        placeholder="SEO üçün başlıq"
                      />
                      <Textarea
                        label="Meta təsvir"
                        name="metaDescription"
                        value={formData.metaDescription || ''}
                        onChange={(e) => handleChange('metaDescription', e.target.value)}
                        rows={2}
                        placeholder="SEO üçün təsvir"
                      />
                      <Input
                        label="Meta açar sözlər"
                        name="metaKeywords"
                        value={formData.metaKeywords || ''}
                        onChange={(val) => handleChange('metaKeywords', val)}
                        placeholder="açar söz1, açar söz2, açar söz3"
                      />
                    </div>
                  </details>
                </div>
              </form>

              {/* Footer */}
              <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-ui-line bg-ui-tint">
                <Button variant="ghost" onClick={onClose} disabled={isSubmitting || isUploading}>
                  Ləğv et
                </Button>
                <Button
                  type="submit"
                  form={formId}
                  disabled={isSubmitting || isUploading}
                  variant="primary"
                  loading={isSubmitting}
                  loadingText="Saxlanılır..."
                >
                  {mode === 'create' ? 'Yarat' : 'Yenilə'}
                </Button>
              </div>
            </div>
    </dialog>
  );
}
