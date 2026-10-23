import Link from 'next/link';
import Icon from '@/components/storefront/Icon';
import { hryvnias, type OrderResult } from '@/lib/checkout-types';
import { bankDetailsHref } from '@/lib/rekvizyty';
import { BankAccountDetails, BankPaymentQr } from './BankDetails';
/** Bank details for an order paid by bank transfer (html/src/components/bank-transfer-content.ejs). */
export default function BankTransferResult({ order, accountHref }: { order: OrderResult; accountHref: string }) {
  return <>
    <section className="section bank-transfer-hero container">
      <span className="bank-transfer-icon"><Icon name="landmark" /></span>
      <span className="eyebrow">БАНКІВСЬКИЙ ПЕРЕКАЗ</span>
      <h1>Реквізити для оплати</h1>
      <p>Замовлення <strong>{order.number}</strong> прийняте. Відскануйте QR-код або перекажіть точну суму за реквізитами нижче.</p>
    </section>
    <section className="section bank-transfer-content container">
      <div className="checkout-layout checkout-layout--bank">
        <div className="bank-details-card">
          <div className="bank-details-card-head"><div><span className="eyebrow">ДАНІ КОМПАНІЇ</span><h2>Платіжні реквізити</h2></div></div>
          {order.bankAccounts[0] ? <BankPaymentQr account={order.bankAccounts[0]} amount={order.total / 100} orderNumber={order.number} /> : null}
          {order.bankAccounts.length ? order.bankAccounts.map((account, index) => <BankAccountDetails key={index} account={account} orderNumber={order.number} />)
            : <div className="bank-details-notice"><Icon name="circle-alert" /><p>Реквізити зараз недоступні. Ми надішлемо їх на ваш email або зателефонуємо найближчим часом.</p></div>}
          {order.bankAccounts.length ? <div className="bank-details-notice"><Icon name="circle-alert" /><p>Вкажіть у призначенні платежу номер замовлення, щоб ми швидко знайшли ваш переказ. <Link className="text-link" href={bankDetailsHref(order.number, order.total / 100)}>Посилання на реквізити</Link>, щоб оплатити з іншого пристрою чи переслати.</p></div> : null}
        </div>
        <aside className="bank-order-card">
          <span className="eyebrow">ДО СПЛАТИ</span>
          <strong>{hryvnias(order.total)}</strong>
          <dl>
            <div><dt>Номер замовлення</dt><dd>{order.number}</dd></div>
            <div><dt>Статус</dt><dd>Очікує оплати</dd></div>
          </dl>
          <Link className="button button-dark bank-order-confirm" href="/catalog">Продовжити покупки <Icon name="arrow-right" /></Link>
          {accountHref ? <Link className="text-link bank-order-back" href={accountHref}>Замовлення в кабінеті</Link> : <Link className="text-link bank-order-back" href="/">На головну</Link>}
          <p>Зарахування банківського переказу може тривати до одного робочого дня. Ми повідомимо, щойно отримаємо оплату.</p>
        </aside>
      </div>
    </section>
  </>;
}
