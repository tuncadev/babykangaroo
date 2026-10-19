import type { ReactNode } from 'react';
import '@/styles/checkout.css';
import '@/styles/account.css';

// Route-only styles stay out of the shared stylesheet that every page loads first (PageSpeed 2026-10-19).
export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
