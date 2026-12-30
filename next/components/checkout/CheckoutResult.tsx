import Link from 'next/link';
import Icon from '@/components/storefront/Icon';
import BankTransferResult from '@/components/checkout/BankTransferResult';
import ResultRefresh from '@/components/checkout/ResultRefresh';
import PurchaseEvent from '@/components/analytics/PurchaseEvent';
import { hryvnias, type OrderResult } from '@/lib/checkout-types';
const views = {
  paid: { tone: 'success', icon: 'circle-check', eyebrow: 'ОПЛАТУ ОТРИМАНО', title: 'Оплату успішно завершено', description: 'Дякуємо! Ми вже готуємо ваші меблі до відправлення.', status: 'Оплачено' },
  accepted: { tone: 'thanks', icon: 'package-check', eyebrow: 'ЗАМОВЛЕННЯ ПРИЙНЯТО', title: 'Дякуємо за замовлення!', description: 'Ми надішлемо підтвердження на email і повідомимо, коли меблі вирушать у дорогу.', status: 'Готуємо до відправлення' },
  pending: { tone: 'thanks', icon: 'clock', eyebrow: 'ПЕРЕВІРЯЄМО ОПЛАТУ', title: 'Очікуємо підтвердження оплати', description: 'Платіжний сервіс ще обробляє оплату. Оновіть сторінку за хвилину або завершіть оплату ще раз.', status: 'Очікує оплати' },
  failed: { tone: 'failed', icon: 'circle-alert', eyebrow: 'ПЛАТІЖ ВІДХИЛЕНО', title: 'Не вдалося завершити оплату', description: 'Замовлення збережене. Спробуйте ще раз або оберіть інший спосіб оплати.', status: 'Очікує оплати' },
} as const;
/** «Покупка частинами»: pending means the buyer has not approved it in the monobank app yet; the page refreshes itself. */
const approval = { tone: 'thanks', icon: 'smartphone', eyebrow: 'ПІДТВЕРДЖЕННЯ В ЗАСТОСУНКУ', title: 'Підтвердіть покупку частинами', description: 'Ми надіслали заявку в monobank. Відкрийте push-повідомлення в застосунку monobank і підтвердьте покупку частинами — ця сторінка оновиться сама.', status: 'Очікує підтвердження' } as const;
/** Order result (html/src/components/checkout-result.ejs): success, thank-you, pending or failed; bank transfer shows the bank details. */
export default function CheckoutResult({ order, retryFailed, accountHref }: { order: OrderResult; retryFailed: boolean; accountHref: string }) {
  const purchase = order.outcome !== 'pending' && order.outcome !== 'failed' && !order.test ? <PurchaseEvent order={{ id: order.id, number: order.number, outcome: order.outcome, total: order.total, currency: order.currency, test: order.test, analyticsReceipt: order.analyticsReceipt }} /> : null;
  if (order.outcome === 'bank') return <>{purchase}<BankTransferResult order={order} accountHref={accountHref} /></>;
  const waiting = order.installments && order.outcome === 'pending';
  const view = waiting ? approval : views[order.outcome];
  const canRetry = order.online && (order.outcome === 'failed' || (order.outcome === 'pending' && !order.installments));
  return <section className={`section checkout-result checkout-result--${view.tone} container`}>
    {purchase}{waiting && <ResultRefresh />}
    <div className="checkout-result-visual"><span className="checkout-result-icon"><Icon name={view.icon} /></span></div>
    <div className="checkout-result-content">
      <span className="eyebrow">{view.eyebrow}</span>
      <h1>{view.title}</h1>
      <p>{retryFailed ? 'Не вдалося відкрити сторінку оплати. Спробуйте трохи згодом або зателефонуйте нам.' : view.description}{order.test ? ' Це тестовий платіж: гроші не списуються.' : ''}</p>
      <dl className="checkout-result-meta">
        <div><dt>Номер замовлення</dt><dd>{order.number}</dd></div>
        <div><dt>Сума</dt><dd>{hryvnias(order.total)}</dd></div>
        <div><dt>Статус</dt><dd>{view.status}</dd></div>
      </dl>
      <div className="checkout-result-actions">
        {canRetry ? <form action="/api/checkout/retry" method="post"><button className="button button-dark" type="submit">{order.outcome === 'failed' ? 'Спробувати ще раз' : 'Перейти до оплати'} <Icon name="arrow-right" /></button></form>
          : <Link className="button button-dark" href="/catalog">Продовжити покупки <Icon name="arrow-right" /></Link>}
        {accountHref ? <Link className="text-link" href={accountHref}>Замовлення в кабінеті</Link> : canRetry ? <Link className="text-link" href="/cart">Повернутися до кошика</Link> : <Link className="text-link" href="/">На головну</Link>}
      </div>
    </div>
  </section>;
}
