import { NextRequest, NextResponse } from 'next/server';
import { ACCOUNT_COOKIE, AccountError, accountRequest } from '@/lib/account-server';
import { emptyAddress, invalidAddressFields, type AccountAddress } from '@/lib/account-types';
import { sameOrigin } from '@/lib/same-origin';
const headers = { 'Cache-Control': 'private, no-store' };

/** Copies only the known address fields from untrusted input. */
function readAddress(input: unknown): AccountAddress {
  const source = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const address = { ...emptyAddress };
  for (const key of Object.keys(emptyAddress) as (keyof AccountAddress)[]) {
    if (key === 'isDefault') address.isDefault = source.isDefault === true;
    else if (typeof source[key] === 'string') (address as Record<string, unknown>)[key] = (source[key] as string).slice(0, 200);
  }
  address.delivery = source.delivery === 'courier' ? 'courier' : 'branch';
  return address;
}

/** Address book actions: {action: 'save', address} | {action: 'delete' | 'default', id}. Returns the updated list. */
export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return NextResponse.json({ error: 'Недозволений запит.' }, { status: 403, headers });
  try {
    const session = request.cookies.get(ACCOUNT_COOKIE)?.value;
    if (!session) throw new AccountError(401, 'Увійдіть до кабінету.');
    const input = await request.json().catch(() => ({}));
    const id = typeof input?.id === 'string' ? input.id.slice(0, 20) : '';
    switch (input?.action) {
      case 'save': {
        const address = readAddress(input.address);
        if (invalidAddressFields(address).length) throw new AccountError(400, 'Перевірте поля адреси.');
        return NextResponse.json(await accountRequest('addresses/save', { session, address }), { headers });
      }
      case 'delete': return NextResponse.json(await accountRequest('addresses/delete', { session, id }), { headers });
      case 'default': return NextResponse.json(await accountRequest('addresses/default', { session, id }), { headers });
      default: throw new AccountError(400, 'Невідома дія.');
    }
  } catch (error) {
    return NextResponse.json({ error: error instanceof AccountError ? error.message : 'Не вдалося зберегти адресу.' }, { status: error instanceof AccountError ? error.status : 502, headers });
  }
}
