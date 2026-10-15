import Link from 'next/link';
import Icon from '@/components/storefront/Icon';
const views = {
  unavailable: { tone: 'failed', icon: 'circle-alert', eyebrow: 'НЕВІДОМА ПОМИЛКА', title: 'Не вдалося перевірити замовлення', description: 'Сталася помилка під час перевірки оплати. Оновіть сторінку за хвилину. Якщо ви вже оплатили, замовлення збережене, і ми зв’яжемося з вами.' },
  missing: { tone: 'thanks', icon: 'circle-alert', eyebrow: 'ЗАМОВЛЕННЯ', title: 'Замовлення не знайдено', description: 'Відкрийте цю сторінку в тому ж браузері, де оформлювали замовлення, або зателефонуйте нам.' },
} as const;
/** Result page when the order cannot be read: WordPress or the provider failed, or no order in this browser. */
export default function CheckoutResultError({ reason }: { reason: keyof typeof views }) {
  const view = views[reason];
  return <section className={`section checkout-result checkout-result--${view.tone} container`}>
    <div className="checkout-result-visual"><span className="checkout-result-icon"><Icon name={view.icon} /></span></div>
    <div className="checkout-result-content">
      <span className="eyebrow">{view.eyebrow}</span>
      <h1>{view.title}</h1>
      <p>{view.description}</p>
      <div className="checkout-result-actions">
        {reason === 'unavailable' ? <Link className="button button-dark" href="/checkout/result">Оновити сторінку <Icon name="arrow-right" /></Link>
          : <Link className="button button-dark" href="/cart">До кошика <Icon name="arrow-right" /></Link>}
        <Link className="text-link" href="/contacts">Зв’язатися з нами</Link>
      </div>
    </div>
  </section>;
}
