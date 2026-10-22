import { notFound } from 'next/navigation';

// The design-template showcases (/cta-templates, /product-section-templates-responsive) are internal pages ported
// from the html/ reference. They render in development (`next dev`) and return 404 in production unless the server
// runs with SHOW_TEMPLATES=1. Read at request time: the routes using this are force-dynamic, so no 200 is prerendered.
export function requireDesignTemplates(): void {
  if (process.env.NODE_ENV === 'production' && process.env.SHOW_TEMPLATES !== '1') notFound();
}
