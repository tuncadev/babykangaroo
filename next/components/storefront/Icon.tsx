import { createElement } from 'react';
import icons from './icons.json';
export default function Icon({ name, className = '' }: { name: string; className?: string }) {
  const paths = (icons as unknown as Record<string, [string, Record<string, string>][]>)[name] ?? (icons as unknown as Record<string, [string, Record<string, string>][]>)['arrow-up-right'];
  return <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths.map(([tag, attrs], i) => createElement(tag, { ...attrs, key: i }))}</svg>;
}
