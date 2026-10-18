'use client';
import type { ContactField } from '@/lib/contact-reasons';
import { fieldId, today, type FieldValue } from './contact-validation';

/** One reason-specific field (html/src/components/contact/field.ejs). */
export default function ContactFieldInput({ reason, field, value, error, onChange, onBlur }: {
  reason: string; field: ContactField; value: FieldValue | undefined; error: string;
  onChange: (value: FieldValue) => void; onBlur: () => void;
}) {
  const id = fieldId(reason, field.name);
  const described = [field.hint ? `${id}-hint` : '', `${id}-error`].filter(Boolean).join(' ');
  const required = field.required ? <> <span className="cf-req" aria-hidden="true">*</span></> : null;
  const hint = field.hint ? <small className="cf-hint" id={`${id}-hint`}>{field.hint}</small> : null;
  const message = <p className="cf-error" id={`${id}-error`} hidden={!error}>{error}</p>;
  if (field.type === 'radio' || field.type === 'chips') {
    const chosen = Array.isArray(value) ? value : value ? [value] : [];
    const toggle = (option: string) => field.type === 'radio' ? onChange(option) : onChange(chosen.includes(option) ? chosen.filter((item) => item !== option) : [...chosen, option]);
    return <fieldset className={`cf-field cf-field--group cf-field--wide${error ? ' has-error' : ''}`} id={id} tabIndex={-1} aria-describedby={described} aria-invalid={error ? true : undefined}>
      <legend>{field.label}{required}</legend>
      <div className={`cf-options cf-options--${field.type}`}>
        {field.options?.map((option) => <label className="cf-option" key={option}>
          <input type={field.type === 'radio' ? 'radio' : 'checkbox'} name={`${reason}-${field.name}`} value={option} checked={chosen.includes(option)} onChange={() => toggle(option)} onBlur={onBlur} /><span>{option}</span>
        </label>)}
      </div>
      {hint}{message}
    </fieldset>;
  }
  const common = { id, name: field.name, required: field.required, 'aria-describedby': described, 'aria-invalid': error ? true : undefined, onBlur } as const;
  return <div className={`cf-field${error ? ' has-error' : ''}`}>
    <label htmlFor={id}>{field.label}{required}</label>
    {field.type === 'select'
      ? <select {...common} value={typeof value === 'string' ? value : ''} onChange={(event) => onChange(event.target.value)}>
        <option value="">Оберіть…</option>
        {field.options?.map((option) => <option key={option}>{option}</option>)}
      </select>
      : <input {...common} type={field.type} value={typeof value === 'string' ? value : ''} onChange={(event) => onChange(event.target.value)}
        inputMode={field.inputmode} autoComplete={field.autocomplete} placeholder={field.placeholder} max={field.max === 'today' ? today() : undefined} />}
    {hint}{message}
  </div>;
}
