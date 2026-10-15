'use client';
import { useEffect } from 'react';

// Discourages casual copying of product photos: no "Save image as…" menu or dragging images out.
export default function ImageGuard() {
  useEffect(() => {
    const block = (event: Event) => { if (event.target instanceof HTMLImageElement) event.preventDefault(); };
    document.addEventListener('contextmenu', block);
    document.addEventListener('dragstart', block);
    return () => {
      document.removeEventListener('contextmenu', block);
      document.removeEventListener('dragstart', block);
    };
  }, []);
  return null;
}
