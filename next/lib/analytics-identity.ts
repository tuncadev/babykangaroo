/** Only legacy, explicitly permitted matching fields. Raw contact data is never a wire field. */
export type IdentityLane = 'google' | 'meta';
export type IdentityHashes = Partial<Record<'em' | 'ph' | 'fn' | 'ln' | 'country', string>>;
const hash = /^[a-f0-9]{64}$/;
export function readIdentity(raw: unknown, id: number, eventId: string, lane: IdentityLane): IdentityHashes | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const value = raw as Record<string, unknown>;
  if (value.id !== id || value.eventId !== eventId || value.lane !== lane || !value.hashes || typeof value.hashes !== 'object' || Array.isArray(value.hashes)) return null;
  const result: IdentityHashes = {};
  const fields = lane === 'google' ? ['em','ph'] as const : ['em','ph','fn','ln','country'] as const;
  const input = value.hashes as Record<string, unknown>;
  for (const key of Object.keys(input)) if (!fields.some(field => field === key)) return null;
  for (const field of fields) {
    const entry = input[field];
    if (entry !== undefined) {
      if (typeof entry !== 'string' || !hash.test(entry)) return null;
      result[field] = entry;
    }
  }
  return result;
}
