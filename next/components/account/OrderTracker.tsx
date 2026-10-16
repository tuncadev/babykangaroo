import Icon from '@/components/storefront/Icon';
import { ORDER_STEPS, orderStatus } from '@/lib/account-types';

/** html/src/components/account/tracker.ejs: the four "hops" of an order. */
export default function OrderTracker({ number, status }: { number: string; status: string }) {
  const step = orderStatus(status).step;
  return <ol className="hop-tracker" aria-label={`Статус замовлення ${number}`}>
    {ORDER_STEPS.map((item, index) => <li key={item.label} className={index < step ? 'is-done' : index === step ? 'is-current' : ''} aria-current={index === step ? 'step' : undefined}>
      {index > 0 && <span className="hop-arc" aria-hidden="true"></span>}
      <span className="hop-stop"><Icon name={index < step ? 'check' : item.icon} /></span>
      <strong>{item.label}</strong>
      <span className="sr-only">{index < step ? '— виконано' : index === step ? '— поточний етап' : '— очікується'}</span>
    </li>)}
  </ol>;
}
