'use client';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import Link from 'next/link';
import Icon from '@/components/storefront/Icon';
import { contactReasons, findReason } from '@/lib/contact-reasons';
import ContactForm, { type ShopContacts } from './ContactForm';

const AI = 'ai';
const tabs = [AI, ...contactReasons.map((reason) => reason.id)];

/** Direct contacts from «Дані магазину» (html/src/components/contact/shop-contacts.ejs); hidden when WordPress is unavailable. */
function Contacts({ contacts }: { contacts: ShopContacts }) {
  return <div className="cf-contacts cf-contacts--compact">
    <a href={contacts.phoneHref}><Icon name="phone" /><span><small>Телефон</small>{contacts.phone}</span></a>
    <a href={`mailto:${contacts.email}`}><Icon name="mail" /><span><small>E-mail</small>{contacts.email}</span></a>
    {contacts.hours && <p><Icon name="clock" /><span><small>Відповідаємо</small>{contacts.hours}</span></p>}
  </div>;
}

/**
 * «Центр підтримки» (approved html/src/contact-4.html): vertical reason tabs with roving focus, the form for the
 * chosen reason, and help for it on the right. «AI-консультант» is the first tab and only a placeholder for now.
 * ?reason=<id> opens a reason directly; the address follows the chosen tab.
 */
export default function ContactCenter({ contacts }: { contacts: ShopContacts | null }) {
  const [active, setActive] = useState<string>(contactReasons[0].id);
  const buttons = useRef<Record<string, HTMLButtonElement | null>>({});
  const reason = findReason(active) ?? contactReasons[0];
  const ai = active === AI;

  useEffect(() => {
    const preset = new URLSearchParams(window.location.search).get('reason');
    if (findReason(preset)) setActive(preset as string);
  }, []);

  const select = (id: string, focus = false) => {
    setActive(id);
    const url = new URL(window.location.href);
    if (id === AI) url.searchParams.delete('reason'); else url.searchParams.set('reason', id);
    window.history.replaceState(window.history.state, '', url);
    if (focus) buttons.current[id]?.focus();
  };
  const keys = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const moves: Record<string, number> = { ArrowDown: index + 1, ArrowRight: index + 1, ArrowUp: index - 1, ArrowLeft: index - 1, Home: 0, End: tabs.length - 1 };
    if (!(event.key in moves)) return;
    event.preventDefault();
    select(tabs[(moves[event.key] + tabs.length) % tabs.length], true);
  };
  const tab = (id: string, index: number, icon: string, label: string, short: string) =>
    <button key={id} type="button" role="tab" id={`cv4-tab-${id}`} aria-controls="cv4-panel" aria-selected={active === id} tabIndex={active === id ? 0 : -1}
      ref={(element) => { buttons.current[id] = element; }} onClick={() => select(id)} onKeyDown={(event) => keys(event, index)}>
      <Icon name={icon} /><span><b>{label}</b><small>{short}</small></span>
    </button>;

  return <div className="cv4__layout">
    <div className="cv4__tabs" role="tablist" aria-label="Тема звернення" aria-orientation="vertical">
      {tab(AI, 0, 'sparkles', 'AI-консультант', 'Швидкі відповіді цілодобово')}
      {contactReasons.map((item, index) => tab(item.id, index + 1, item.icon, item.label, item.short))}
    </div>
    <div className="cv4__panel" id="cv4-panel" role="tabpanel" aria-labelledby={`cv4-tab-${active}`}>
      {/* AI assistant placeholder (owner request 2026-10-18): the agent is wired up in a later task. */}
      <div className="cv4__ai" hidden={!ai}>
        <span className="cv4__ai-icon"><Icon name="sparkles" /></span>
        <h2 className="cv4__title">AI-консультант</h2>
        <p>Скоро тут з’явиться помічник, який відповідатиме на питання про меблі, замовлення й доставку в будь-який час.</p>
        <p className="cf-small">Поки що оберіть тему ліворуч і напишіть нам — відповімо в робочі години.</p>
      </div>
      <div hidden={ai}><ContactForm reason={reason} contacts={contacts} /></div>
    </div>
    <aside className={`cv4__help${ai ? ' is-ai' : ''}`} aria-label="Підказки для теми">
      {!ai && <div data-reason-panel={reason.id}>
        <h3>Що підготувати</h3>
        <ul className="cv4__prepare">{reason.prepare.map((item) => <li key={item}><Icon name="check" />{item}</li>)}</ul>
        {reason.faq.length > 0 && <>
          <h3>Часті питання</h3>
          <div className="cv4__faq">{reason.faq.map((item) => <details key={item.q}><summary>{item.q}<Icon name="chevron-down" /></summary><p>{item.a}</p></details>)}</div>
        </>}
        {reason.links && <p className="cf-prepare__links">{reason.links.map((link) => <Link key={link.href} className="text-link" href={link.href}>{link.label} <Icon name="arrow-up-right" /></Link>)}</p>}
      </div>}
      {contacts && <div className="cv4__direct"><h3>Напряму</h3><Contacts contacts={contacts} /></div>}
    </aside>
  </div>;
}
