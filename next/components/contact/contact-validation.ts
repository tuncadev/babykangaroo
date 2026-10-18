import { MESSAGE_MIN, type ContactField, type ContactReason } from '@/lib/contact-reasons';

/** Client checks for the contact form; WordPress repeats them (babykangaroo-contact Reasons.php). */
export type FieldValue = string | string[];
export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const today = () => new Date().toISOString().slice(0, 10);
export const fieldId = (reason: string, name: string) => `cf-${reason}-${name}`;

export function fieldError(field: ContactField, value: FieldValue | undefined): string {
  if (field.type === 'chips') return '';
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text) return field.required ? field.errorRequired || 'Заповніть це поле.' : '';
  if (field.pattern && !new RegExp(field.pattern).test(text.replace(/\s/g, ''))) return field.errorPattern || 'Перевірте це поле.';
  if (field.type === 'date' && field.max === 'today' && text > today()) return field.errorMax || 'Дата не може бути в майбутньому.';
  return '';
}

export function phoneDigits(value: string) {
  let digits = value.replace(/\D/g, '');
  if (digits.length === 10 && digits.startsWith('0')) digits = `38${digits}`;
  return digits;
}
export function formatPhone(value: string) {
  const match = phoneDigits(value).match(/^380(\d{2})(\d{3})(\d{2})(\d{2})$/);
  return match ? `+380 ${match[1]} ${match[2]} ${match[3]} ${match[4]}` : value.trim();
}

export type CommonValues = { message: string; name: string; phone: string; email: string; channel: string; consent: boolean; website: string };

export function commonError(key: keyof CommonValues, values: CommonValues, reason: ContactReason): string {
  switch (key) {
    case 'message': {
      const text = values.message.trim();
      if (!text) return reason.message.optional ? '' : 'Напишіть кілька слів про ваше питання.';
      return text.length < MESSAGE_MIN ? 'Опишіть трохи детальніше — щонайменше 10 символів.' : '';
    }
    case 'name': return values.name.trim() ? '' : 'Вкажіть, як до вас звертатися.';
    case 'phone':
      if (!values.phone.trim()) return 'Вкажіть номер телефону.';
      return /^380\d{9}$/.test(phoneDigits(values.phone)) ? '' : 'Вкажіть номер у форматі +380 XX XXX XX XX.';
    case 'email':
      if (!values.email.trim()) return reason.requireEmail ? 'Для співпраці потрібен e-mail.' : '';
      return EMAIL.test(values.email.trim()) ? '' : 'Вкажіть e-mail у форматі name@example.com.';
    case 'consent': return values.consent ? '' : 'Потрібна ваша згода, щоб ми могли відповісти.';
    default: return '';
  }
}

/** Server error keys → element ids of the form. */
export function serverErrorId(reason: string, key: string) {
  if (['message', 'name', 'phone', 'email', 'consent', 'files'].includes(key)) return `cf-${key}`;
  return fieldId(reason, key);
}
