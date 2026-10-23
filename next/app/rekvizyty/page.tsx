import Link from 'next/link';
import StorefrontShell from '@/components/storefront/StorefrontShell';
import Icon from '@/components/storefront/Icon';
import { BankAccountDetails, BankPaymentQr } from '@/components/checkout/BankDetails';
import { getBusiness } from '@/lib/business';
import { bankAccounts } from '@/lib/checkout-server';
import { money } from '@/lib/homepage-types';
import { parseAmount, parseOrderNumber } from '@/lib/payment-qr';
import { BANK_DETAILS_PATH } from '@/lib/rekvizyty';
import { pageMetadata } from '@/lib/seo';

// Bank details come live from WooCommerce; a shared link carries its own order and sum. Public but kept out of
// search engines and the sitemap on purpose (owner decision 2026-10-23, as on maruderm).
export const dynamic = 'force-dynamic';
export const metadata = pageMetadata({
  title: 'Реквізити для оплати — BabyKangaroo',
  description: 'Банківські реквізити BabyKangaroo для оплати замовлення переказом на рахунок.',
  path: BANK_DETAILS_PATH,
  noindex: true,
});

export default async function Page({ searchParams }: { searchParams: Promise<{ order?: string; amount?: string }> }) {
  const params = await searchParams;
  const orderNumber = parseOrderNumber(params.order);
  const amount = orderNumber ? parseAmount(params.amount) : 0;
  const [accounts, business] = await Promise.all([bankAccounts(), getBusiness()]);
  return <StorefrontShell><main id="main">
    <section className="section bank-transfer-hero container">
      <span className="bank-transfer-icon"><Icon name="landmark" /></span>
      <span className="eyebrow">БАНКІВСЬКИЙ ПЕРЕКАЗ</span>
      <h1>Реквізити для оплати</h1>
      <p>{orderNumber ? <>Замовлення <strong>{orderNumber}</strong>. </> : null}Оплатіть замовлення переказом на наш рахунок і вкажіть номер замовлення в призначенні платежу. Ми відправимо замовлення, щойно надійдуть кошти.</p>
    </section>
    <section className="section bank-transfer-content container">
      <div className="checkout-layout checkout-layout--bank">
        <div className="bank-details-card">
          <div className="bank-details-card-head"><div><span className="eyebrow">ДАНІ КОМПАНІЇ</span><h2>Платіжні реквізити</h2></div></div>
          {accounts[0] ? <BankPaymentQr account={accounts[0]} amount={amount} orderNumber={orderNumber} /> : null}
          {accounts.length ? accounts.map((account, index) => <BankAccountDetails key={index} account={account} orderNumber={orderNumber} copy />)
            : <div className="bank-details-notice"><Icon name="circle-alert" /><p>Реквізити зараз недоступні. <Link className="text-link" href="/contacts?reason=order">Напишіть нам</Link>, і ми надішлемо їх на ваш email.</p></div>}
          {accounts.length ? <div className="bank-details-notice"><Icon name="circle-alert" /><p>Вкажіть у призначенні платежу номер замовлення, щоб ми швидко знайшли ваш переказ.</p></div> : null}
        </div>
        <aside className="bank-order-card">
          {amount ? <><span className="eyebrow">ДО СПЛАТИ</span><strong>{money(amount)}</strong></> : <span className="eyebrow">ПРОДАВЕЦЬ</span>}
          <dl>
            {orderNumber ? <div><dt>Номер замовлення</dt><dd>{orderNumber}</dd></div> : null}
            {business ? <>
              <div><dt>Продавець</dt><dd>{business.seller.name}</dd></div>
              <div><dt>РНОКПП</dt><dd>{business.seller.taxId}</dd></div>
              <div><dt>Адреса</dt><dd>{business.address.full}</dd></div>
            </> : null}
          </dl>
          <Link className="button button-dark bank-order-confirm" href="/contacts?reason=order">Питання щодо оплати <Icon name="arrow-right" /></Link>
          <Link className="text-link bank-order-back" href="/legal#seller-contacts">Усі дані продавця</Link>
          <p>Зарахування банківського переказу може тривати до одного робочого дня. Ми повідомимо, щойно отримаємо оплату.</p>
        </aside>
      </div>
    </section>
  </main></StorefrontShell>;
}
