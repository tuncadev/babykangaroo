'use client';
import { Fragment, useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import Icon from '@/components/storefront/Icon';
import { contactChannels, MESSAGE_MAX, UPLOAD_CHUNK, type ContactReason } from '@/lib/contact-reasons';
import ContactFieldInput from './ContactFieldInput';
import ContactFiles, { type PickedFile } from './ContactFiles';
import { commonError, fieldError, fieldId, formatPhone, serverErrorId, type CommonValues, type FieldValue } from './contact-validation';

export type ShopContacts = { phone: string; phoneHref: string; email: string; hours: string };
type Problem = { id: string; label: string; message: string };
const CHANNEL_TEXT: Record<string, string> = { 'Дзвінок': 'дзвінком', 'SMS або месенджер': 'повідомленням', 'E-mail': 'листом на e-mail' };
const emptyCommon: CommonValues = { message: '', name: '', phone: '', email: '', channel: contactChannels[0], consent: false, website: '' };
const COMMON_LABELS: Record<string, string> = { message: 'Повідомлення', name: 'Імʼя', phone: 'Телефон', email: 'E-mail', consent: 'Згода' };

/**
 * The contact form of the approved design (html/src/components/contact/*.ejs, example 4): fields follow the reason,
 * errors show next to each field and in a summary, files go up in chunks, then the request goes to /api/contact.
 */
export default function ContactForm({ reason, contacts }: { reason: ContactReason; contacts: ShopContacts | null }) {
  const [values, setValues] = useState<Record<string, Record<string, FieldValue>>>({});
  const [common, setCommon] = useState<CommonValues>(emptyCommon);
  const [files, setFiles] = useState<PickedFile[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problems, setProblems] = useState<Problem[]>([]);
  const [sending, setSending] = useState<number | null>(null);
  const [notice, setNotice] = useState('');
  const [success, setSuccess] = useState<{ number: string; rows: { label: string; value: string }[]; channel: string } | null>(null);
  const [live, setLive] = useState('');
  const summaryRef = useRef<HTMLDivElement>(null);
  const successRef = useRef<HTMLHeadingElement>(null);
  const previous = useRef(reason.id);
  const announce = (text: string) => { setLive(''); requestAnimationFrame(() => setLive(text)); };
  const reasonValues = values[reason.id] ?? {};

  // A new reason: its own fields, attachment rules and no stale errors.
  useEffect(() => {
    if (previous.current === reason.id) return;
    previous.current = reason.id;
    setErrors({});
    setProblems([]);
    setNotice('');
    setFiles((current) => {
      if (current.length) announce('Тема змінилася, додані файли прибрано.');
      current.forEach((item) => item.url && URL.revokeObjectURL(item.url));
      return [];
    });
  }, [reason.id]);

  useEffect(() => { if (problems.length) summaryRef.current?.focus(); }, [problems]);
  useEffect(() => { if (success) successRef.current?.focus(); }, [success]);

  const setError = (id: string, message: string) => setErrors((current) => {
    if ((current[id] ?? '') === message) return current;
    const next = { ...current };
    if (message) next[id] = message; else delete next[id];
    return next;
  });
  const setField = (name: string, value: FieldValue) => {
    setValues((current) => ({ ...current, [reason.id]: { ...(current[reason.id] ?? {}), [name]: value } }));
    const field = reason.fields.find((item) => item.name === name);
    const id = fieldId(reason.id, name);
    if (field && errors[id]) setError(id, fieldError(field, value));
  };
  const setCommonValue = <K extends keyof CommonValues>(key: K, value: CommonValues[K]) => {
    const next = { ...common, [key]: value };
    setCommon(next);
    if (errors[`cf-${key}`]) setError(`cf-${key}`, commonError(key, next, reason));
  };
  const blurCommon = (key: keyof CommonValues) => {
    const next = key === 'phone' ? { ...common, phone: formatPhone(common.phone) } : common;
    if (key === 'phone') setCommon(next);
    if (typeof next[key] === 'string' && (next[key] as string).trim()) setError(`cf-${key}`, commonError(key, next, reason));
  };

  const validate = (): Problem[] => {
    const found: Problem[] = [];
    const next: Record<string, string> = {};
    reason.fields.forEach((field) => {
      const message = fieldError(field, reasonValues[field.name]);
      const id = fieldId(reason.id, field.name);
      if (message) { next[id] = message; found.push({ id, label: field.label, message }); }
    });
    (['message', 'name', 'phone', 'email', 'consent'] as const).forEach((key) => {
      const message = commonError(key, common, reason);
      if (message) { next[`cf-${key}`] = message; found.push({ id: `cf-${key}`, label: key === 'message' ? reason.message.label : COMMON_LABELS[key], message }); }
    });
    const min = reason.attachments.min ?? 0;
    if (reason.attachments.max && files.length < min) {
      const message = min === 1 ? 'Додайте хоча б одне фото.' : `Додайте щонайменше ${min} файли.`;
      next['cf-files'] = message;
      found.push({ id: 'cf-files', label: reason.attachments.label ?? 'Файли', message });
    }
    setErrors(next);
    return found;
  };

  const upload = async (picked: PickedFile, onBytes: (bytes: number) => void): Promise<string> => {
    let id = '';
    for (let offset = 0; offset < picked.file.size; offset += UPLOAD_CHUNK) {
      const chunk = picked.file.slice(offset, offset + UPLOAD_CHUNK);
      const body = new FormData();
      body.set('meta', JSON.stringify({ upload: id, reason: reason.id, name: picked.file.name, size: picked.file.size, offset }));
      body.set('chunk', chunk, 'chunk.bin');
      const response = await fetch('/api/contact/upload', { method: 'POST', body });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : `${picked.file.name}: не вдалося завантажити.`);
      id = data.upload;
      onBytes(chunk.size);
    }
    return id;
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (sending !== null) return;
    setNotice('');
    const found = validate();
    setProblems(found);
    if (found.length) return;
    setSending(0);
    try {
      const total = files.reduce((sum, item) => sum + item.file.size, 0) || 1;
      let sent = 0;
      const ids: string[] = [];
      for (const picked of files) ids.push(await upload(picked, (bytes) => { sent += bytes; setSending(Math.round((sent / total) * 100)); }));
      const response = await fetch('/api/contact', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: reason.id, fields: reasonValues, ...common, files: ids }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const serverErrors = (data.errors ?? {}) as Record<string, string>;
        const mapped = Object.entries(serverErrors).map(([key, message]) => ({ id: serverErrorId(reason.id, key), label: reason.fields.find((field) => field.name === key)?.label ?? COMMON_LABELS[key] ?? '', message }));
        if (mapped.length) {
          setErrors(Object.fromEntries(mapped.map(({ id, message }) => [id, message])));
          setProblems(mapped);
        } else {
          setNotice(typeof data.error === 'string' ? data.error : 'Не вдалося надіслати. Спробуйте ще раз.');
        }
        return;
      }
      setSuccess({ number: String(data.number ?? ''), rows: summaryRows(), channel: common.channel });
      announce('Звернення надіслано.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Не вдалося надіслати. Спробуйте ще раз.');
    } finally {
      setSending(null);
    }
  };

  const summaryRows = () => {
    const rows = [{ label: 'Тема', value: reason.label }];
    reason.fields.forEach((field) => {
      const value = reasonValues[field.name];
      const text = Array.isArray(value) ? value.join(', ') : (value ?? '').trim();
      if (text) rows.push({ label: field.label.replace(' (необовʼязково)', ''), value: text });
    });
    if (common.message.trim()) rows.push({ label: reason.message.label.replace(' (необовʼязково)', ''), value: common.message.trim() });
    if (files.length) rows.push({ label: reason.attachments.label ?? 'Файли', value: files.map((item) => item.file.name).join(', ') });
    rows.push({ label: 'Імʼя', value: common.name.trim() }, { label: 'Телефон', value: common.phone.trim() });
    if (common.email.trim()) rows.push({ label: 'E-mail', value: common.email.trim() });
    rows.push({ label: 'Як зручніше відповісти', value: common.channel });
    return rows;
  };

  const again = () => {
    files.forEach((item) => item.url && URL.revokeObjectURL(item.url));
    setValues({});
    setCommon(emptyCommon);
    setFiles([]);
    setErrors({});
    setProblems([]);
    setSuccess(null);
    requestAnimationFrame(() => document.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus());
  };

  const jump = (id: string) => {
    const target = document.getElementById(id);
    (target?.matches('fieldset') ? target.querySelector<HTMLElement>('input') : target)?.focus();
  };

  if (success) {
    return <section className="cf-success" aria-labelledby="cf-success-title">
      <span className="cf-success__icon"><Icon name="circle-check" /></span>
      <h2 id="cf-success-title" tabIndex={-1} ref={successRef}>Дякуємо, звернення прийнято</h2>
      <p>{success.number && <>Номер звернення <b>{success.number}</b>. </>}Відповімо {CHANNEL_TEXT[success.channel] ?? 'дзвінком'}{contacts?.hours ? ` у робочі години: ${contacts.hours}` : ' у робочі години'}.</p>
      <dl className="cf-review">{success.rows.map((row) => <Fragment key={row.label}><dt>{row.label}</dt><dd>{row.value}</dd></Fragment>)}</dl>
      <button type="button" className="button button-outline" onClick={again}>Надіслати ще одне звернення <Icon name="rotate-ccw" /></button>
    </section>;
  }

  const err = (id: string) => errors[id] ?? '';
  const described = (id: string, hint = false) => [hint ? `${id}-hint` : '', `${id}-error`].filter(Boolean).join(' ');
  const messageId = 'cf-message';
  return <form className="cf-form" action="/api/contact" method="post" noValidate onSubmit={submit}>
    <h2 className="cv4__title">{reason.label}</h2>
    <p className="cf-note cf-note--info">{reason.hint}</p>
    {problems.length > 0 && <div className="cf-summary" tabIndex={-1} ref={summaryRef}>
      <h2><Icon name="circle-alert" /> Перевірте форму</h2>
      <ul>{problems.map((problem) => <li key={problem.id}><a href={`#${problem.id}`} onClick={(event) => { event.preventDefault(); jump(problem.id); }}>{problem.label ? `${problem.label}: ` : ''}{problem.message}</a></li>)}</ul>
    </div>}
    <fieldset className="cf-reason-fields">
      <legend className="sr-only">{reason.label}</legend>
      <div className="cf-grid">
        {reason.fields.map((field) => <ContactFieldInput key={`${reason.id}-${field.name}`} reason={reason.id} field={field} value={reasonValues[field.name]} error={err(fieldId(reason.id, field.name))}
          onChange={(value) => setField(field.name, value)}
          onBlur={() => { const value = reasonValues[field.name]; if (value && (Array.isArray(value) ? value.length : value.trim())) setError(fieldId(reason.id, field.name), fieldError(field, value)); }} />)}
      </div>
    </fieldset>
    <div className="cf-grid">
      <div className={`cf-field cf-field--wide cf-message${err(messageId) ? ' has-error' : ''}`}>
        <label htmlFor={messageId}>{reason.message.label} {!reason.message.optional && <span className="cf-req" aria-hidden="true">*</span>}</label>
        <textarea id={messageId} name="message" rows={5} maxLength={MESSAGE_MAX} required={!reason.message.optional} placeholder={reason.message.placeholder} value={common.message}
          aria-describedby={`cf-message-count ${messageId}-error`} aria-invalid={err(messageId) ? true : undefined}
          onChange={(event) => setCommonValue('message', event.target.value)} onBlur={() => blurCommon('message')} />
        <small className="cf-hint cf-count" id="cf-message-count">{common.message.length} / {MESSAGE_MAX}</small>
        <p className="cf-error" id={`${messageId}-error`} hidden={!err(messageId)}>{err(messageId)}</p>
      </div>
      <ContactFiles reason={reason} files={files} onChange={(next) => { setFiles(next); if (errors['cf-files'] && next.length >= (reason.attachments.min ?? 0)) setError('cf-files', ''); }}
        error={err('cf-files')} onError={(message) => setError('cf-files', message)} announce={announce} />
    </div>
    <h3 className="cv4__sub">Контакти</h3>
    <div className="cf-grid">
      <div className={`cf-field${err('cf-name') ? ' has-error' : ''}`}>
        <label htmlFor="cf-name">Імʼя <span className="cf-req" aria-hidden="true">*</span></label>
        <input id="cf-name" name="name" type="text" autoComplete="name" required value={common.name} aria-describedby={described('cf-name')} aria-invalid={err('cf-name') ? true : undefined}
          onChange={(event) => setCommonValue('name', event.target.value)} onBlur={() => blurCommon('name')} />
        <p className="cf-error" id="cf-name-error" hidden={!err('cf-name')}>{err('cf-name')}</p>
      </div>
      <div className={`cf-field${err('cf-phone') ? ' has-error' : ''}`}>
        <label htmlFor="cf-phone">Телефон <span className="cf-req" aria-hidden="true">*</span></label>
        <input id="cf-phone" name="phone" type="tel" autoComplete="tel" inputMode="tel" placeholder="+380 __ ___ __ __" required value={common.phone} aria-describedby={described('cf-phone')} aria-invalid={err('cf-phone') ? true : undefined}
          onChange={(event) => setCommonValue('phone', event.target.value)} onBlur={() => blurCommon('phone')} />
        <p className="cf-error" id="cf-phone-error" hidden={!err('cf-phone')}>{err('cf-phone')}</p>
      </div>
      <div className={`cf-field cf-field--wide${err('cf-email') ? ' has-error' : ''}`}>
        <label htmlFor="cf-email">E-mail {reason.requireEmail ? <span className="cf-req" aria-hidden="true">*</span> : <span>(необовʼязково)</span>}</label>
        <input id="cf-email" name="email" type="email" autoComplete="email" required={reason.requireEmail} value={common.email} aria-describedby={described('cf-email', true)} aria-invalid={err('cf-email') ? true : undefined}
          onChange={(event) => setCommonValue('email', event.target.value)} onBlur={() => blurCommon('email')} />
        <small className="cf-hint" id="cf-email-hint">{reason.requireEmail ? 'Надішлемо комерційну пропозицію.' : 'Надішлемо копію звернення.'}</small>
        <p className="cf-error" id="cf-email-error" hidden={!err('cf-email')}>{err('cf-email')}</p>
      </div>
      <fieldset className="cf-field cf-field--group cf-field--wide">
        <legend>Як зручніше відповісти</legend>
        <div className="cf-options cf-options--radio">
          {contactChannels.map((channel) => <label className="cf-option" key={channel}><input type="radio" name="channel" value={channel} checked={common.channel === channel} onChange={() => setCommonValue('channel', channel)} /><span>{channel}</span></label>)}
        </div>
      </fieldset>
    </div>
    <div className="cf-grid">
      <div className={`cf-field cf-field--wide cf-consent${err('cf-consent') ? ' has-error' : ''}`}>
        <label className="cf-check"><input id="cf-consent" type="checkbox" name="consent" value="yes" required checked={common.consent} aria-describedby="cf-consent-error" aria-invalid={err('cf-consent') ? true : undefined}
          onChange={(event) => setCommonValue('consent', event.target.checked)} /><span>Погоджуюся на обробку персональних даних відповідно до <Link href="/legal#privacy-policy">Політики конфіденційності</Link>.</span></label>
        <p className="cf-error" id="cf-consent-error" hidden={!err('cf-consent')}>{err('cf-consent')}</p>
      </div>
      <div className="cf-trap" aria-hidden="true"><label>Сайт <input type="text" name="website" tabIndex={-1} autoComplete="off" value={common.website} onChange={(event) => setCommon({ ...common, website: event.target.value })} /></label></div>
    </div>
    {notice && <p className="cf-summary" role="alert">{notice}</p>}
    <button className="button button-primary" type="submit" disabled={sending !== null} aria-busy={sending !== null || undefined}>
      {sending === null ? <>Надіслати звернення <Icon name="send" /></> : `Надсилаємо…${files.length ? ` ${sending}%` : ''}`}
    </button>
    <p className="sr-only" aria-live="polite">{live}</p>
  </form>;
}
