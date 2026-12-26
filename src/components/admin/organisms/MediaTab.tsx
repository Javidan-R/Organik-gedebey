import { cryptoId } from "@/components/admin/products/productEditorFields";
import { Product, ProductImage } from "@/types/products";
import { DropResult, DragDropContext, Droppable, Draggable } from "@hello-pangea/dnd";
import {
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ImageIcon,
  Link2,
  GripVertical,
  Loader2,
  Star,
  Maximize2,
  Trash2,
  TriangleAlert,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState, useRef } from "react";
import toast from "react-hot-toast";
import { adminFetch } from "@/lib/fetch-admin";
import { Video } from "lucide-react";
import { INPUT_BASE } from "../products/productEditorFields";
import FormGroup from "../../shared/FormGroup";
import StorefrontImage from "@/components/StorefrontImage";
import { YaylaqPhotoPicker } from "@/components/admin/media/YaylaqPhotoPicker";

const MAX_IMAGES = 10;
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const MAX_CAMERA_FILE_SIZE = 35 * 1024 * 1024; // server ilə eyni limit
const ACCEPTED_TYPES = /^image\/(png|jpe?g|webp|avif|gif)$/i;

type MediaTabProps = {
  product: Product;
  setProduct: React.Dispatch<React.SetStateAction<Product>>;
  onBusyChange?: (busy: boolean) => void;
};

function useStableImageIds(images: ProductImage[]) {
  return useMemo(() => {
    const occurrences = new Map<string, number>();
    return images.map((image) => {
      const source = image.id || image.url;
      const occurrence = (occurrences.get(source) ?? 0) + 1;
      occurrences.set(source, occurrence);
      const id = image.id && occurrence === 1
        ? image.id
        : `legacy:${JSON.stringify([source, occurrence])}`;
      return { ...image, id };
    });
  }, [images]);
}

/**
 * Yükləməmişdən əvvəl client-side optimizasiya:
 * 2000px-dən böyük şəkilləri resize edir, WebP-yə çevirir → daha sürətli upload + daha yüngül server.
 * Qeyri-şəkil / SVG / GIF üçün orijinal qaytarılır.
 */
async function optimizeImageFile(file: File): Promise<File> {
  if (!ACCEPTED_TYPES.test(file.type) || file.type === 'image/gif' || file.type === 'image/svg+xml') {
    return file;
  }
  try {
    const bitmap = await createImageBitmap(file);
    const maxDim = 2000;
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    // Artıq kiçik və yüngüldürsə toxunma
    if (scale >= 1 && file.size < 400 * 1024) {
      bitmap.close();
      return file;
    }
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bitmap.close();
      return file;
    }
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob =
      (await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/webp', 0.85))) ??
      (await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', 0.85)));
    if (!blob || blob.size >= file.size) return file; // optimizasiya fayda vermirsə orijinal
    const name = file.name.replace(/\.[^.]+$/, '') + '.webp';
    return new File([blob], name, { type: blob.type || 'image/webp' });
  } catch {
    return file; // createImageBitmap dəstəklənmirsə orijinal ilə davam et
  }
}

export function MediaTab({ product, setProduct, onBusyChange }: MediaTabProps) {
  const images = (product.images as ProductImage[]) ?? [];
  const normalizedImages = useStableImageIds(images);
  const [urlInput, setUrlInput] = useState('');
  const [uploadProgress, setUploadProgress] = useState<{ done: number; total: number } | null>(null);
  const busyRef = useRef(false);
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);

  const updateImages = useCallback(
    (next: ProductImage[]) => {
      setProduct((s) => ({ ...s, images: next }));
    },
    [setProduct]
  );

  /* 🔹 1. Link ilə şəkil əlavə etmək */
  const addImage = (source: string, alt = '') => {
    const url = source.trim();
    if (!url || busyRef.current) return;
    if (normalizedImages.length >= MAX_IMAGES) {
      toast.error(`Ən çox ${MAX_IMAGES} şəkil əlavə oluna bilər`);
      return;
    }

    const newImage: ProductImage = {
      id: cryptoId(),
      url,
      alt,
      source: 'url',
    };

    if (normalizedImages.some(image => image.url === url)) {
      toast.error('Bu şəkil artıq əlavə edilib');
      return;
    }
    updateImages([...normalizedImages, newImage]);
    setUrlInput('');
    toast.success('Şəkil əlavə edildi');
  };

  const handleAddUrlImage = () => addImage(urlInput);

  const handleUrlInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleAddUrlImage();
    }
  };

  /* 🔹 2. Paralel upload + client-side optimizasiya + validasiya */
  const handleFileUpload = async (files: FileList | null) => {
    if (!files || files.length === 0 || busyRef.current) return;

    const remaining = MAX_IMAGES - normalizedImages.length;
    if (remaining <= 0) {
      toast.error(`Ən çox ${MAX_IMAGES} şəkil əlavə oluna bilər`);
      return;
    }

    const all = Array.from(files);
    const accepted = all.filter(
      (f) => ACCEPTED_TYPES.test(f.type) && f.size <= MAX_CAMERA_FILE_SIZE
    );
    const rejected = all.length - accepted.length;
    const batch = accepted.slice(0, remaining);

    if (rejected > 0) {
      toast.error(`${rejected} fayl qəbul edilmədi (yalnız PNG/JPG/WebP/AVIF/GIF, maks 35MB mənbə)`);
    }
    if (batch.length === 0) return;
    if (batch.length < accepted.length) {
      toast(`Yalnız ${remaining} yer qaldığı üçün ${accepted.length - batch.length} fayl atlandı`, {
        icon: 'ℹ️',
      });
    }

    busyRef.current = true;
    onBusyChange?.(true);
    setUploadProgress({ done: 0, total: batch.length });
    let finished = 0;
    const bumpProgress = () => {
      finished += 1;
      setUploadProgress({ done: finished, total: batch.length });
    };

    // Two concurrent decodes/uploads bound mobile memory consumption.
    const results: PromiseSettledResult<ProductImage>[] = [];
    for (let offset = 0; offset < batch.length; offset += 2) {
      const group = await Promise.allSettled(batch.slice(offset, offset + 2).map(async file => {
        const optimized = await optimizeImageFile(file);
        if (optimized.size > MAX_FILE_SIZE) throw new Error('Optimallaşdırılmış şəkil 10 MB həddini aşır');
        const body = new FormData();
        body.append('file', optimized);
        body.append('folder', 'products');
        const data = await adminFetch<{ url: string }>('/api/upload', { method: 'POST', body, signal: AbortSignal.timeout(90_000) });
        if (!data.url) throw new Error('Serverdən URL qaytarılmadı');
        return { id: cryptoId(), url: data.url, alt: file.name.replace(/\.[^/.]+$/, ''), source: 'upload' } satisfies ProductImage;
      }).map(task => task.finally(bumpProgress)));
      results.push(...group);
    }

    const created = results
      .filter((r): r is PromiseFulfilledResult<ProductImage> => r.status === 'fulfilled')
      .map((r) => r.value);
    const failed = results.length - created.length;

    if (created.length > 0) {
      setProduct(current => ({ ...current, images: [...(current.images || []), ...created].slice(0, MAX_IMAGES) }));
    }
    if (failed > 0) {
      toast.error(`${failed} şəkil yüklənmədi — yenidən cəhd edin`);
    } else if (created.length > 0) {
      toast.success(`${created.length} şəkil əlavə edildi`);
    }
    setUploadProgress(null);
    busyRef.current = false;
    onBusyChange?.(false);
  };

  const uploadVideo = async (file?: File) => {
    if (!file || busyRef.current) return;
    if (!['video/mp4', 'video/webm', 'video/quicktime'].includes(file.type) || file.size > MAX_FILE_SIZE) {
      toast.error('MP4, MOV və ya WebM formatında maksimum 10 MB video seçin');
      return;
    }
    busyRef.current = true;
    onBusyChange?.(true);
    setUploadProgress({ done: 0, total: 1 });
    try {
      const body = new FormData();
      body.append('file', file);
      body.append('folder', 'products/videos');
      const result = await adminFetch<{ url: string }>('/api/upload', { method: 'POST', body, signal: AbortSignal.timeout(120_000) });
      setProduct(current => ({ ...current, video: result.url }));
      toast.success('Video əlavə edildi');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Video yüklənmədi');
    } finally {
      busyRef.current = false;
      setUploadProgress(null);
      onBusyChange?.(false);
    }
  };

  const resetFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    handleFileUpload(e.target.files);
    e.target.value = ''; // eyni faylı yenidən seçmək mümkün olsun
  };

  /* 🔹 3. Drag & Drop reorder */
  const onDragEnd = (result: DropResult) => {
    if (!result.destination) return;
    const items = Array.from(normalizedImages);
    const [removed] = items.splice(result.source.index, 1);
    items.splice(result.destination.index, 0, removed);
    updateImages(items);
  };

  /* 🔹 4. Alt text dəyişmək */
  const handleAltChange = (id: string, alt: string) => {
    const next = normalizedImages.map((img) =>
      img.id === id ? { ...img, alt } : img
    );
    updateImages(next);
  };

  /* 🔹 5. Şəkli silmək */
  const handleDelete = (id: string) => {
    const next = normalizedImages.filter((img) => img.id !== id);
    updateImages(next);
    setPreviewIndex((p) => (p !== null && p >= next.length ? null : p));
  };

  /* 🔹 6. Əsas şəkil seçmək (ilk sıraya çəkmək) */
  const handleSetPrimary = (id: string) => {
    const idx = normalizedImages.findIndex((img) => img.id === id);
    if (idx <= 0) return;
    const copy = [...normalizedImages];
    const [item] = copy.splice(idx, 1);
    copy.unshift(item);
    updateImages(copy);
  };

  /* 🔹 Preview modal naviqasiya + ESC */
  const previewImage = previewIndex !== null ? normalizedImages[previewIndex] : null;
  const goPreview = useCallback(
    (dir: 1 | -1) => {
      setPreviewIndex((p) =>
        p === null ? p : (p + dir + normalizedImages.length) % normalizedImages.length
      );
    },
    [normalizedImages.length]
  );
  useEffect(() => {
    if (previewIndex === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewIndex(null);
      if (e.key === 'ArrowRight') goPreview(1);
      if (e.key === 'ArrowLeft') goPreview(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [previewIndex, goPreview]);

  return (
    <div className="min-w-0 space-y-5 rounded-ui bg-ui-surface p-2 sm:p-4">
      {/* Üst panel: kamera + qalereya + URL ilə əlavə */}
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
        {/* Kamera ilə şəkil çək */}
        <label
          className={`flex cursor-pointer items-center gap-2 min-h-11 rounded-ui-sm bg-ui-tint px-3 py-2 text-xs font-semibold text-emerald-800 shadow-sm transition hover:bg-emerald-200 ${
            uploadProgress ? 'pointer-events-none opacity-60' : ''
          }`}
        >
          <Camera className="h-4 w-4" />
          <span>Kameradan çək</span>
          <input
            type="file"
            accept="image/*"
            capture="environment"
            onChange={resetFileInput}
            className="sr-only"
            disabled={uploadProgress !== null}
          />
        </label>

        {/* Qalereyadan şəkil seç */}
        <label
          className={`flex cursor-pointer items-center gap-2 min-h-11 rounded-ui-sm bg-ui-tint px-3 py-2 text-xs font-semibold text-blue-800 shadow-sm transition hover:bg-blue-200 ${
            uploadProgress ? 'pointer-events-none opacity-60' : ''
          }`}
        >
          <ImageIcon className="h-4 w-4" />
          <span>Qalereyadan seç</span>
          <input
            type="file"
            accept="image/*"
            multiple
            onChange={resetFileInput}
            className="sr-only"
            disabled={uploadProgress !== null}
          />
        </label>

        {/* URL ilə əlavə */}
        <div className="col-span-2 flex min-w-0 flex-1 items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-2 text-gray-400">
              <Link2 className="h-4 w-4" />
            </span>
            <input
              type="text"
              className={`${INPUT_BASE} pl-8 text-xs`}
              placeholder="https://... link ilə şəkil əlavə et"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              onKeyDown={handleUrlInputKeyDown}
            />
          </div>
          <button
            type="button"
            onClick={handleAddUrlImage}
            className="inline-flex items-center gap-1 rounded-xl bg-gray-900 px-3 py-2 text-xs font-semibold text-white shadow transition hover:bg-black"
          >
            <ImageIcon className="h-3 w-3" />
            Əlavə et
          </button>
        </div>
      </div>

      <YaylaqPhotoPicker allowedCategories={['product']}
        onSelect={photo => addImage(photo.src, photo.label)} />

      {/* Upload progress */}
      {uploadProgress && (
        <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
          <div className="flex-1">
            <p className="text-xs font-semibold text-emerald-800">
              Şəkillər yüklənir… {uploadProgress.done}/{uploadProgress.total}
            </p>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-emerald-100">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                style={{
                  width: `${Math.round((uploadProgress.done / Math.max(1, uploadProgress.total)) * 100)}%`,
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Limit göstəricisi */}
      {normalizedImages.length > 0 && (
        <p className="text-[11px] text-gray-400">
          {normalizedImages.length}/{MAX_IMAGES} şəkil — birinci şəkil əsasdır
        </p>
      )}

      {/* Əgər şəkil yoxdursa info kart */}
      {normalizedImages.length === 0 && (
        <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-gray-300 bg-gray-50 p-8 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100">
            <ImageIcon className="h-6 w-6 text-emerald-600" />
          </div>
          <p className="text-xs font-medium text-gray-600">
            Hələ şəkil əlavə edilməyib
          </p>
          <p className="max-w-xs text-[11px] text-gray-400">
            Kameradan çəkə, qalereyadan seçə və ya link ilə şəkil əlavə edə
            bilərsiniz. Şəkillər avtomatik optimallaşdırılır.
          </p>
        </div>
      )}

      {/* Drag & Drop Grid */}
      {normalizedImages.length > 0 && (
        <DragDropContext onDragEnd={onDragEnd}>
          <Droppable droppableId="product-images">
            {(provided) => (
              <div
                className="grid grid-cols-1 gap-3 min-[380px]:grid-cols-2 md:grid-cols-4"
                ref={provided.innerRef}
                {...provided.droppableProps}
              >
                {normalizedImages.map((img, index) => (
                  <Draggable key={img.id} draggableId={img.id!} index={index}>
                    {(provided, snapshot) => (
                      <div
                        ref={provided.innerRef}
                        {...provided.draggableProps}
                        className={`relative space-y-2 rounded-2xl border bg-gray-50 p-2 shadow-sm transition ${
                          snapshot.isDragging
                            ? 'border-emerald-400 ring-2 ring-emerald-200'
                            : ''
                        }`}
                      >
                        {/* Drag handle */}
                        <div
                          {...provided.dragHandleProps}
                          className="absolute left-2 top-2 z-10 flex cursor-grab items-center rounded-full bg-black/30 px-1 py-0.5 text-[10px] text-white backdrop-blur-sm"
                        >
                          <GripVertical className="mr-1 h-3 w-3" />
                          {index + 1}
                        </div>

                        {/* Şəkil preview */}
                        <div
                          className="group relative aspect-square cursor-pointer overflow-hidden rounded-xl bg-gray-100"
                          onClick={() => setPreviewIndex(index)}
                          role="button"
                          tabIndex={0}
                          aria-label={`Şəkil ${index + 1} böyüt`}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setPreviewIndex(index);
                            }
                          }}
                        >
                          <StorefrontImage
                            src={img.url || ''}
                            alt={img.alt || `Məhsul şəkli ${index + 1}`}
                            fill
                            sizes="(max-width: 379px) 86vw, (max-width: 767px) 43vw, 240px"
                            className="object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                          {index === 0 && (
                            <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-semibold text-white shadow">
                              <Star className="h-3 w-3" />
                              Əsas
                            </span>
                          )}
                          <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-black/50 px-2 py-0.5 text-[10px] text-white opacity-0 backdrop-blur-sm transition-opacity group-hover:opacity-100">
                            <Maximize2 className="h-3 w-3" />
                            Böyüt
                          </span>
                        </div>

                        {/* Alt text */}
                        <input
                          type="text"
                          className={`${INPUT_BASE} text-[11px]`}
                          placeholder="Alt mətni (SEO üçün: məhsulun adı, rəngi, növü...)"
                          value={img.alt ?? ''}
                          onChange={(e) =>
                            handleAltChange(img.id!, e.target.value || '')
                          }
                        />

                        {/* Alt panel: mənbə, əsas etmə, silmə */}
                        <div className="flex items-center justify-between text-[10px] text-gray-500">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 ${
                              img.source === 'upload'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-blue-50 text-blue-700'
                            }`}
                          >
                            {img.source === 'upload' ? (
                              <CheckCircle2 className="h-3 w-3" />
                            ) : (
                              <Link2 className="h-3 w-3" />
                            )}
                            {img.source === 'upload' ? 'Yüklənib' : 'Link'}
                          </span>
                          <div className="flex items-center gap-1">
                            {index > 0 && (
                              <button
                                type="button"
                                onClick={() => handleSetPrimary(img.id!)}
                                className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 transition hover:bg-emerald-100"
                              >
                                Əsas et
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDelete(img.id!)}
                              aria-label="Şəkli sil"
                              className="grid size-11 place-items-center rounded-ui-sm bg-red-50 text-red-600 transition hover:bg-red-100"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </Draggable>
                ))}

                {provided.placeholder}
              </div>
            )}
          </Droppable>
        </DragDropContext>
      )}

      {/* Video URL hissəsi */}
      <FormGroup
        label="Video URL (opsional)"
        icon={<ImageIcon className="h-4 w-4" />}
        description="Qısa MP4, MOV, WebM videosu və ya video keçidi."
      >
        <div className="mb-3 grid gap-2 sm:grid-cols-2">
          <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-ui-sm border border-ui-line bg-ui-tint px-3 text-sm">
            <Video size={18} /> Video çək
            <input type="file" accept="video/*" capture="environment" className="sr-only" disabled={!!uploadProgress}
              onChange={event => { void uploadVideo(event.target.files?.[0]); event.target.value = ''; }} />
          </label>
          <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-ui-sm border border-ui-line bg-ui-tint px-3 text-sm">
            <Video size={18} /> Videonu seç
            <input type="file" accept="video/mp4,video/webm,video/quicktime" className="sr-only" disabled={!!uploadProgress}
              onChange={event => { void uploadVideo(event.target.files?.[0]); event.target.value = ''; }} />
          </label>
        </div>
        {product.video && /\.(mp4|webm|mov)(\?|$)/i.test(product.video) && (
          <video src={product.video} controls playsInline preload="none" className="mb-3 max-h-72 w-full rounded-ui bg-black" />
        )}
        <input
          type="text"
          className={INPUT_BASE}
          placeholder="https://youtube.com/..."
          value={product.video ?? ''}
          onChange={(e) =>
            setProduct((s) => ({ ...s, video: e.target.value || undefined }))
          }
        />
      </FormGroup>

      {/* Premium preview modal — ESC/oxlarla naviqasiya */}
      {previewImage && previewIndex !== null && (
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => setPreviewIndex(null)}
          role="dialog"
          aria-modal="true"
          aria-label={`Şəkil önizləmə ${previewIndex + 1}/${normalizedImages.length}`}
        >
          <div
            className="relative flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl bg-neutral-900 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-3">
              <div className="flex items-center gap-3">
                <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white">
                  {previewIndex + 1} / {normalizedImages.length}
                </span>
                {previewImage.alt && (
                  <span className="max-w-[240px] truncate text-xs text-white/60">
                    {previewImage.alt}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setPreviewIndex(null)}
                aria-label="Bağla"
                className="rounded-full bg-white/10 p-2 text-white transition hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Şəkil */}
            <div className="relative flex-1 overflow-hidden bg-black/40">
              <StorefrontImage
                src={previewImage.url || ''}
                alt={previewImage.alt || 'Preview'}
                fill
                sizes="(max-width: 896px) 100vw, 896px"
                className="object-contain"
              />
              {normalizedImages.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => goPreview(-1)}
                    aria-label="Əvvəlki şəkil"
                    className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-black/50 p-2.5 text-white backdrop-blur-sm transition hover:bg-black/70"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => goPreview(1)}
                    aria-label="Növbəti şəkil"
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-black/50 p-2.5 text-white backdrop-blur-sm transition hover:bg-black/70"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </>
              )}
            </div>

            {/* Alt Footer: mənbə + xəbərdarlıq */}
            <div className="flex items-center justify-between border-t border-white/10 px-5 py-3">
              <span className="inline-flex items-center gap-1.5 text-[11px] text-white/50">
                {previewImage.source === 'upload' ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <TriangleAlert className="h-3.5 w-3.5 text-amber-400" />
                )}
                {previewImage.source === 'upload'
                  ? 'Cloudinary-də saxlanılır'
                  : 'Xarici link — mövcudluğu zəmanət verilmir'}
              </span>
              <span className="text-[11px] text-white/40">ESC — bağla · ← → — keçid</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
export default MediaTab;
