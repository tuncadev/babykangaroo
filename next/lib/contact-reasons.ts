/**
 * «Зв'яжіться з нами» reasons (approved design: html/src/contact-4.html, data html/src/assets/data/contact.js).
 * Fields, requirements, patterns and attachment limits must match the WordPress rules in
 * wp-content/mu-plugins/babykangaroo-contact/Reasons.php, which validates every request again.
 */
import reasons from './content/contact-reasons.json';

export type ContactField = {
  name: string;
  label: string;
  type: 'text' | 'date' | 'select' | 'radio' | 'chips';
  required?: boolean;
  pattern?: string;
  inputmode?: 'numeric' | 'text';
  autocomplete?: string;
  placeholder?: string;
  hint?: string;
  options?: string[];
  max?: 'today';
  errorRequired?: string;
  errorPattern?: string;
  errorMax?: string;
};

export type ContactReason = {
  id: string;
  label: string;
  short: string;
  icon: string;
  hint: string;
  prepare: string[];
  faq: { q: string; a: string }[];
  links?: { href: string; label: string }[];
  requireEmail?: boolean;
  fields: ContactField[];
  message: { label: string; placeholder: string; optional?: boolean };
  attachments: { max: number; min?: number; accept?: string; maxMb?: number; label?: string; hint?: string };
};

export const contactReasons = reasons as ContactReason[];
export const contactChannels = ['Дзвінок', 'SMS або месенджер', 'E-mail'] as const;
export const MESSAGE_MIN = 10;
export const MESSAGE_MAX = 2000;
/** Files travel to WordPress in chunks under the host's 2 MB PHP upload limit. */
export const UPLOAD_CHUNK = 1536 * 1024;

export const findReason = (id: string | null | undefined) => contactReasons.find((reason) => reason.id === id) ?? null;
