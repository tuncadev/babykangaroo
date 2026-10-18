'use client';
import { useRef, useState, type DragEvent } from 'react';
import Icon from '@/components/storefront/Icon';
import type { ContactReason } from '@/lib/contact-reasons';

/** A picked file; url is the preview for images the browser can show. */
export type PickedFile = { key: string; file: File; url: string };
const MB = 1024 * 1024;
const size = (bytes: number) => `${(bytes / MB).toLocaleString('uk-UA', { maximumFractionDigits: 1 })} МБ`;

function accepts(accept: string, file: File) {
  const types = accept.split(',').filter(Boolean);
  const extension = `.${file.name.split('.').pop()?.toLowerCase()}`;
  return !types.length || types.some((type) => type === file.type || type === extension || (type === 'image/heic' && extension === '.heic'));
}

/** Attachments with limits from the reason, drag and drop and removal (html/src/components/contact/attachments.ejs). */
export default function ContactFiles({ reason, files, onChange, error, onError, announce }: {
  reason: ContactReason; files: PickedFile[]; onChange: (files: PickedFile[]) => void;
  error: string; onError: (message: string) => void; announce: (text: string) => void;
}) {
  const { max, min = 0, accept = '', maxMb = 0, label = 'Файли', hint = '' } = reason.attachments;
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [over, setOver] = useState(false);

  const add = (incoming: File[]) => {
    const rejected: string[] = [];
    const next = [...files];
    for (const file of incoming) {
      if (next.length >= max) rejected.push(`${file.name}: можна додати не більше ${max}`);
      else if (!accepts(accept, file)) rejected.push(`${file.name}: цей формат не підходить`);
      else if (maxMb && file.size > maxMb * MB) rejected.push(`${file.name}: більше ${maxMb} МБ`);
      else next.push({ key: `${file.name}-${file.size}-${Math.random().toString(36).slice(2, 8)}`, file, url: file.type.startsWith('image/') && file.type !== 'image/heic' ? URL.createObjectURL(file) : '' });
    }
    onChange(next);
    onError(rejected.join('. '));
    const added = next.length - files.length;
    if (added) announce(`Додано файлів: ${added}. Усього: ${next.length} з ${max}.`);
    if (input.current) input.current.value = '';
  };

  const remove = (index: number) => {
    const removed = files[index];
    if (removed.url) URL.revokeObjectURL(removed.url);
    const next = files.filter((_, position) => position !== index);
    onChange(next);
    announce(`Файл ${removed.file.name} видалено.`);
    requestAnimationFrame(() => {
      const buttons = list.current?.querySelectorAll<HTMLButtonElement>('button') ?? [];
      (buttons[Math.min(index, buttons.length - 1)] ?? input.current)?.focus();
    });
  };

  const drop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    setOver(false);
    add([...event.dataTransfer.files]);
  };

  if (!max) return null;
  return <div className={`cf-field cf-field--wide cf-attach${error ? ' has-error' : ''}`}>
    <span className="cf-attach__label" id="cf-files-label">{label} {min > 0 && <span className="cf-req" aria-hidden="true">*</span>}</span>
    <label className={`cf-drop${over ? ' is-over' : ''}${files.length >= max ? ' is-full' : ''}`} onDragOver={(event) => { event.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop}>
      <Icon name="paperclip" />
      <span><b>Додати файли</b> або перетягніть сюди</span>
      <input ref={input} id="cf-files" type="file" name="files" multiple accept={accept} aria-labelledby="cf-files-label" aria-describedby="cf-files-hint cf-files-error" aria-invalid={error ? true : undefined} onChange={(event) => add([...(event.target.files ?? [])])} />
    </label>
    <small className="cf-hint" id="cf-files-hint">{hint}</small>
    <ul className="cf-files" ref={list} aria-label="Додані файли" hidden={!files.length}>
      {files.map(({ key, file, url }, index) => <li key={key}>
        {/* eslint-disable-next-line @next/next/no-img-element -- local preview of the shopper's own file */}
        {url ? <img src={url} alt="" /> : <Icon name="file-text" />}
        <span><b>{file.name}</b><small>{size(file.size)}</small></span>
        <button type="button" aria-label={`Видалити файл ${file.name}`} onClick={() => remove(index)}><Icon name="x" /></button>
      </li>)}
    </ul>
    <p className="cf-error" id="cf-files-error" hidden={!error}>{error}</p>
  </div>;
}
