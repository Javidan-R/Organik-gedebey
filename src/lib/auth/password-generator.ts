/** Browser-only password suggestion. No persistence, telemetry or network request. */
export function generatePassword(length = 20, source: Pick<Crypto, 'getRandomValues'> = globalThis.crypto): string {
  if (!Number.isInteger(length) || length < 12 || length > 64) throw new RangeError('Password length must be 12–64');
  if (!source?.getRandomValues) throw new Error('Secure random generation is unavailable');
  const groups = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnopqrstuvwxyz', '23456789', '!@#$%&*?'];
  const alphabet = groups.join('');
  const sample = (size: number) => {
    const byte = new Uint8Array(1);
    const limit = 256 - 256 % size;
    do { source.getRandomValues(byte); } while (byte[0] >= limit);
    return byte[0] % size;
  };
  const letters = groups.map(group => group[sample(group.length)]);
  while (letters.length < length) letters.push(alphabet[sample(alphabet.length)]);
  for (let i = letters.length - 1; i > 0; i--) { const j = sample(i + 1); [letters[i], letters[j]] = [letters[j], letters[i]]; }
  return letters.join('');
}
