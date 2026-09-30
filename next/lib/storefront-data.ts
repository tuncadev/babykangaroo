import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { getHomepage } from './homepage';
import { PREVIEW_COOKIE, validPreview } from './preview';
export const getStorefrontData = cache(async () => {
  const token = (await cookies()).get(PREVIEW_COOKIE)?.value;
  const preview = validPreview(token);
  return { ...await getHomepage(preview ? token : undefined), preview };
});
