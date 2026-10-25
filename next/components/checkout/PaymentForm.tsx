'use client';
import { useEffect, useId, useState, type FormEvent } from 'react';
import Link from 'next/link';
import Icon from '@/components/storefront/Icon';
import { useCommerce } from '@/components/commerce/CommerceProvider';
import { currency } from '@/lib/commerce-types';
import { deliveryAddress, deliveryLabel, invalidFields, type CheckoutDetails, type PaymentMethod } from '@/lib/checkout-types';
import CheckoutSummary from './CheckoutSummary';
import { clearDetails, loadDetails } from './checkout-storage';
import { adAddPaymentInfo } from '@/lib/ads';
const look = { online: ['credit-card', ''], parts: ['clock', ' payment-method-icon--navy'], receipt: ['wallet', ' payment-method-icon--red'], bank: ['landmark', ' payment-method-icon--navy'], other: ['credit-card', ''] } as const;
const panels = {
  online: ['shield-check', 'Захищена оплата на сторінці платіжного сервісу', 'Після підтвердження ми перенаправимо вас до сертифікованого платіжного партнера. BabyKangaroo не зберігає реквізити картки.'],
  parts: ['smartphone', 'Підтвердження в застосунку monobank', 'Після оформлення monobank надішле push-повідомлення: підтвердьте покупку частинами в застосунку, і буде списано перший платіж. Покупка частинами доступна клієнтам monobank.'],
  receipt: ['store', 'Оплата при отриманні замовлення', 'Сплатіть замовлення карткою або готівкою після огляду меблів у відділенні Нової пошти. Нова пошта бере комісію за грошовий переказ (накладений платіж) за своїми тарифами — її сплачує отримувач.'],
  bank: ['landmark', 'Оплата за реквізитами після оформлення', 'Реквізити для переказу з’являться одразу після підтвердження замовлення.'],
  other: ['shield-check', 'Оплата після оформлення', 'Ми зв’яжемося з вами, щоб підтвердити замовлення та оплату.'],
} as const;
/** Step 3 (html/src/components/payment-content.ejs): payment method, review and order placement. */
export default function PaymentForm({ methods }: { methods: PaymentMethod[] }) {
  const { cart, cartReady } = useCommerce();
  const [details, setDetails] = useState<CheckoutDetails | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [selected, setSelected] = useState(methods[0]?.id ?? '');
  const [terms, setTerms] = useState(false);
  const [parts, setParts] = useState(0);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const statusId = useId();
  const consentError = !!status && !terms;
  useEffect(() => { setDetails(loadDetails()); setLoaded(true); }, []);
  const method = methods.find((item) => item.id === selected);
  const ready = !!details && !invalidFields(details).length;
  const fee = cart && details?.delivery === 'courier' ? cart.courierFee * 10 ** cart.minorUnit : 0;
  const total = cart ? currency(String(Number(cart.total) + fee), cart.currency, cart.minorUnit) : '';
  const count = method?.kind === 'parts' && method.parts?.length ? (method.parts.includes(parts) ? parts : method.parts[0]) : 0;
  const monthly = (n: number) => cart ? currency(String(Math.ceil((Number(cart.total) + fee) / n)), cart.currency, cart.minorUnit) : '';
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!terms) { setStatus('Підтвердьте згоду з умовами оформлення замовлення.'); document.querySelector<HTMLInputElement>('.payment-content [name="terms"]')?.focus(); return; }
    if (!ready || !method) return;
    setBusy(true); setStatus('');
    if (cart && details) await adAddPaymentInfo(cart, method.title, details).catch(() => {});
    try {
      const response = await fetch('/api/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ details, paymentMethod: method.id, terms, parts: count }) });
      const data = await response.json();
      if (!response.ok || typeof data.redirect !== 'string') throw new Error(data.error || 'Не вдалося оформити замовлення.');
      clearDetails();
      window.location.assign(data.redirect);
    } catch (reason) { setStatus(reason instanceof Error ? reason.message : 'Не вдалося оформити замовлення.'); setBusy(false); }
  };
  if (cartReady && cart && !cart.items.length) return <section className="section payment-content container"><p className="checkout-review-missing">У кошику немає товарів. <Link href="/catalog">Перейдіть до каталогу</Link>.</p></section>;
  const panel = panels[method?.kind ?? 'online'];
  return <section className="section payment-content container">
    <div className="checkout-layout">
      <form className="checkout-form" noValidate onSubmit={submit}>
        <section className="checkout-card">
          <div className="checkout-card-heading"><span>01</span><div><small>Спосіб оплати</small><h2>Як зручно оплатити?</h2></div></div>
          {methods.length ? <div className="payment-methods" role="radiogroup" aria-label="Спосіб оплати">{methods.map((item) => <label key={item.id} className={`payment-method${item.id === selected ? ' is-selected' : ''}`}>
            <input type="radio" name="paymentMethod" value={item.id} checked={item.id === selected} onChange={() => setSelected(item.id)} /><span className="payment-method-radio" />
            <span className={`payment-method-icon${look[item.kind][1]}`}><Icon name={look[item.kind][0]} /></span>
            <span className="payment-method-copy"><strong>{item.title}</strong><small>{item.description}</small></span>
            {item.test ? <span className="payment-method-tag">Тестовий режим</span> : item.kind === 'receipt' ? <span className="payment-method-tag">Комісія НП</span> : item.kind === 'bank' ? <span className="payment-method-tag payment-method-tag--navy">IBAN</span> : null}
          </label>)}</div> : <p className="checkout-review-missing">Оплата на сайті тимчасово недоступна. Зателефонуйте нам, і ми оформимо замовлення.</p>}
          {method?.kind === 'parts' && method.parts?.length ? <label className="checkout-field checkout-field--wide"><span>Кількість платежів</span>
            <select name="parts" value={count} onChange={(event) => setParts(Number(event.target.value))}>{method.parts.map((n) => <option key={n} value={n}>{n} платежів по ≈ {monthly(n)}</option>)}</select>
          </label> : null}
          {method && <div className="payment-panel"><span className="payment-panel-shield"><Icon name={panel[0]} /></span><div><strong>{panel[1]}</strong><p>{panel[2]}</p></div></div>}
        </section>
        <section className="checkout-card">
          <div className="checkout-card-heading"><span>02</span><div><small>Перевірка даних</small><h2>Контакти й доставка</h2></div></div>
          <div className="payment-review">{loaded && (ready && details ? <>
            <article className="payment-review-item"><span><Icon name="user" /></span><div><small>Отримувач</small><strong>{details.firstName} {details.lastName}</strong><p>{details.phone} · {details.email}</p></div><Link href="/checkout" aria-label="Редагувати контактні дані">Редагувати</Link></article>
            <article className="payment-review-item"><span><Icon name="map-pin" /></span><div><small>Доставка</small><strong>{deliveryLabel(details)}</strong><p>{deliveryAddress(details)}</p></div><Link href="/checkout" aria-label="Редагувати доставку">Редагувати</Link></article>
          </> : <p className="checkout-review-missing">Дані доставки не знайдено. <Link href="/checkout">Поверніться на крок доставки</Link>.</p>)}</div>
        </section>
        <label className={`payment-consent${consentError ? ' has-error' : ''}`}><input type="checkbox" name="terms" checked={terms} required aria-invalid={consentError} aria-describedby={consentError ? statusId : undefined} onChange={(event) => { setTerms(event.target.checked); setStatus(''); }} /><span className="payment-consent-box" /><p>Підтверджую замовлення та погоджуюсь з <Link href="/legal#public-offer">публічною офертою</Link>.</p></label>
        <div className="checkout-form-actions"><Link href="/checkout">← Повернутися до доставки</Link><button className="button button-dark" type="submit" disabled={busy || !ready || !method}><span>{busy ? 'Зачекайте…' : method?.kind === 'online' ? `Сплатити ${total}` : method?.kind === 'parts' ? 'Оформити покупку частинами' : 'Підтвердити замовлення'}</span> <Icon name="lock" /></button></div>
        <p id={statusId} className={`checkout-form-status${status ? ' is-error' : ''}`} aria-live="polite">{status}</p>
      </form>
      <CheckoutSummary eyebrow="ФІНАЛЬНА ПЕРЕВІРКА" className="payment-summary" courier={details?.delivery === 'courier'}>
        <div className="checkout-summary-secure"><span><Icon name="shield-check" /></span><div><strong>Безпечне оформлення</strong><small>Дані захищені під час передавання</small></div></div>
      </CheckoutSummary>
    </div>
  </section>;
}
