import { NextRequest, NextResponse } from 'next/server';
import { requireAdminAuth, AuthError } from '@/lib/auth';
import { checkRateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { matchesMediaSignature } from '@/lib/security/media-validation';
import { logger } from '@/lib/logger';

const MAX_SIZE = 10 * 1024 * 1024;
// COURIER: yalnız çatdırılma təsdiq fotoşəkili üçün (təhlükəsizlik yoxlamaları eynidir)
const ROLES = ['ADMIN', 'SUPERADMIN', 'MANAGER', 'COURIER'];
function failure(error: unknown) {
  if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
  logger.error('Media operation failed', { error });
  return NextResponse.json({ error: 'Fayl əməliyyatı uğursuz oldu' }, { status: 500 });
}
export async function POST(request: NextRequest) {
  try {
    const { user } = await requireAdminAuth(request, ROLES);
    const limit = checkRateLimit('media:upload', user.id, 20, 60_000);
    if (!limit.allowed) {
      const result = rateLimitResponse('Bir az sonra yenidən cəhd edin', limit.retryAfterSec);
      return NextResponse.json(result.body, { status: result.status, headers: result.headers });
    }
    if (Number(request.headers.get('content-length') ?? 0) > MAX_SIZE + 1024 * 1024) return NextResponse.json({ error: 'Fayl çox böyükdür' }, { status: 413 });
    const form = await request.formData();
    const file = form.get('file');
    const folder = form.get('folder') || 'yaylaq';
    if (!(file instanceof File) || file.size === 0) return NextResponse.json({ error: 'Fayl tələb olunur', code: 'NO_FILE' }, { status: 400 });
    if (file.size > MAX_SIZE) return NextResponse.json({ error: 'Fayl 10MB-dan böyük ola bilməz', code: 'FILE_TOO_LARGE' }, { status: 413 });
    if (typeof folder !== 'string' || folder.length > 100 || !/^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/.test(folder)) return NextResponse.json({ error: 'Qovluq düzgün deyil' }, { status: 400 });
    const buffer = Buffer.from(await file.arrayBuffer());
    if (!matchesMediaSignature(file.type, buffer)) return NextResponse.json({ error: 'Fayl formatı dəstəklənmir', code: 'INVALID_TYPE' }, { status: 400 });
    // Optional provider configuration is loaded only after authorization and validation.
    const { default: cloudinary } = await import('@/lib/cloudinary');
    // Buffer-i birbaşa stream et — base64 data-URI (~33% şişkinlik) əvəzinə
    const result = await new Promise<{ secure_url: string; public_id: string; width?: number; height?: number; format?: string; bytes?: number; resource_type?: string }>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder,
          resource_type: file.type.startsWith('video/') ? 'video' : 'image',
          transformation: file.type.startsWith('video/')
            ? [{ width: 1280, crop: 'limit', quality: 'auto', fetch_format: 'mp4' }]
            : [{ quality: 'auto', fetch_format: 'auto' }, { width: 2000, crop: 'limit' }],
        },
        (error, res) => (error ? reject(error) : resolve(res as never))
      );
      stream.end(buffer);
    });
    return NextResponse.json({ success: true, url: result.secure_url, publicId: result.public_id, width: result.width, height: result.height, format: result.format, size: result.bytes, resourceType: result.resource_type });
  } catch (error) { return failure(error); }
}
export async function DELETE(request: NextRequest) {
  try {
    await requireAdminAuth(request, ROLES);
    const body = await request.json().catch(() => null);
    const publicId = body?.publicId;
    const resourceType = body?.resourceType ?? 'image';
    if (typeof publicId !== 'string' || !/^[a-zA-Z0-9_/-]{1,250}$/.test(publicId) || publicId.includes('..') || !['image', 'video'].includes(resourceType)) return NextResponse.json({ error: 'Fayl identifikatoru düzgün deyil' }, { status: 400 });
    const { default: cloudinary } = await import('@/lib/cloudinary');
    const result = await cloudinary.uploader.destroy(publicId, { resource_type: resourceType });
    if (['ok', 'not found'].includes(result.result)) return NextResponse.json({ success: true, result: result.result });
    return NextResponse.json({ error: 'Fayl silinmədi' }, { status: 502 });
  } catch (error) { return failure(error); }
}
