import type { NextRequest } from 'next/server';
import { z } from 'zod';
import { AuthError, requireAdminAuth } from '@/lib/auth';
import { validateCsrfToken } from '@/lib/csrf';
import { logger } from '@/lib/logger';
import { bakuToday, operationRange } from '@/lib/operations/contracts';
import { LedgerError } from '@/lib/retail/accounting';
import { commandSchema, dateField, kindField } from '@/lib/retail/contracts';
import { auditHistory, downloadBackup, readCostBasis, readLedger, readPhoto, writeLedger } from '@/lib/retail/service';

const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
const ownerRoles = ['ADMIN', 'SUPERADMIN'];
const json = (data: unknown, status = 200) => Response.json(data, { status, headers });

function failure(error: unknown) {
  if (error instanceof AuthError) return json({ error: error.message }, error.status);
  if (error instanceof LedgerError) return json({ error: error.message }, 409);
  if (error instanceof RangeError || error instanceof z.ZodError || error instanceof SyntaxError) {
    return json({ error: 'Daxil edilən məlumatları və tarix aralığını yoxlayın.' }, 400);
  }
  if (typeof error === 'object' && error && 'code' in error && error.code === '22003') {
    return json({ error: 'Miqdar və ya məbləğ saxlanma həddini aşır.' }, 400);
  }
  if (typeof error === 'object' && error && 'code' in error && error.code === '23505') {
    return json({ error: 'Bu qeyd artıq mövcuddur.' }, 409);
  }
  logger.error('Retail request failed', { code: typeof error === 'object' && error && 'code' in error ? error.code : 'unknown' });
  return json({ error: 'Məlumat bazası hazırda əlçatan deyil. Bir az sonra yenidən cəhd edin.' }, 503);
}

export async function GET(request: NextRequest) {
  try {
    await requireAdminAuth(request, ownerRoles);
    const params = request.nextUrl.searchParams;
    if (params.get('view') === 'backup') {
      return new Response(await downloadBackup(), { headers: { ...headers, 'Content-Type': 'application/json',
        'Content-Disposition': `attachment; filename="yaylaq-ledger-${bakuToday()}.json"` } });
    }
    if (params.get('view') === 'audit') return json(await auditHistory());
    if (params.get('view') === 'basis') {
      return json(await readCostBasis(z.uuid().parse(params.get('product')), dateField.parse(params.get('day')),
        z.uuid().optional().parse(params.get('entry') ?? undefined)));
    }
    if (params.has('photo')) {
      const photo = await readPhoto(z.uuid().parse(params.get('photo')));
      if (!photo) return json({ error: 'Şəkil tapılmadı.' }, 404);
      const [header, content] = photo.split(',');
      return new Response(new Uint8Array(Buffer.from(content, 'base64')), {
        headers: { ...headers, 'Content-Type': header.slice(5, -7), 'Content-Security-Policy': "default-src 'none'; sandbox" },
      });
    }
    const today = bakuToday();
    const from = params.get('from') ?? today;
    const to = params.get('to') ?? today;
    operationRange(from, to);
    if (to > today) throw new RangeError();
    const kind = kindField.nullable().parse(params.get('kind'));
    const page = z.coerce.number().int().min(1).max(10000).parse(params.get('page') ?? 1);
    const search = z.string().max(120).parse(params.get('search') ?? '');
    return json(await readLedger(from, to, kind, page, search, today, params.get('view') === 'export'));
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireAdminAuth(request, ownerRoles);
    if (!(await validateCsrfToken(request))) return json({ error: 'Sorğu təsdiqlənmədi.' }, 403);
    const reader = request.body?.getReader();
    if (!reader) return json({ error: 'Sorğunun məlumatları boşdur.' }, 400);
    const decoder = new TextDecoder();
    let size = 0;
    let text = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 1_450_000) {
        await reader.cancel();
        return json({ error: 'Fayl həddi aşılıb.' }, 413);
      }
      text += decoder.decode(value, { stream: true });
    }
    const command = commandSchema.parse(JSON.parse(text + decoder.decode()));
    await writeLedger(command, user.id);
    return json({ ok: true });
  } catch (error) {
    return failure(error);
  }
}
