export function pusherPublicConfig(key?: string, cluster?: string) {
  const publicKey = key?.trim() ?? '';
  const location = cluster?.trim().toLowerCase() ?? '';
  return /^[a-z0-9]{8,64}$/i.test(publicKey) && /^[a-z][a-z0-9]{1,11}$/.test(location)
    ? { key: publicKey, cluster: location }
    : null;
}

export function pusherErrorCode(value: unknown): number | undefined {
  if (!value || typeof value !== 'object') return;
  if ('code' in value && typeof value.code === 'number') return value.code;
  return ('data' in value ? pusherErrorCode(value.data) : undefined)
    ?? ('error' in value ? pusherErrorCode(value.error) : undefined);
}
