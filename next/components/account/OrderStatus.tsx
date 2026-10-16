import { orderStatus } from '@/lib/account-types';

/** html/src/components/account/status.ejs */
export default function OrderStatus({ status }: { status: string }) {
  const view = orderStatus(status);
  return <span className={`order-status order-status--${view.tone}`}><i aria-hidden="true"></i>{view.label}</span>;
}
