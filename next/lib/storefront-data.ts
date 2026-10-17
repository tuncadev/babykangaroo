import 'server-only';
import { cache } from 'react';
import { cookies, draftMode } from 'next/headers';
import { getHomepage } from './homepage';
import { PREVIEW_COOKIE, validPreview } from './preview';

/** The preview token, read only in draft mode (set by /api/preview) so ordinary pages stay static (ISR). */
export const previewToken = cache(async (): Promise<string | undefined> => {
  if (!(await draftMode()).isEnabled) return undefined;
  const token = (await cookies()).get(PREVIEW_COOKIE)?.value;
  return validPreview(token) ? token : undefined;
});

export const getStorefrontData = cache(async () => {
  const token = await previewToken();
  return { ...await getHomepage(token), preview: !!token };
});
