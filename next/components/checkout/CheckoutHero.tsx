import Link from 'next/link';
/** Step header of the checkout (html/src/components/checkout-hero.ejs). */
export default function CheckoutHero({ step, title, eyebrow }: { step: 1 | 2 | 3; title: string; eyebrow: string }) {
  const steps = ['Кошик', 'Доставка', 'Оплата'];
  return <section className="section checkout-hero container">
    <nav className="breadcrumbs" aria-label="Навігаційний ланцюжок"><Link href="/">Головна</Link><span>/</span><span>{title}</span></nav>
    <div className="checkout-hero-content">
      <div><span className="eyebrow">{eyebrow}</span><h1>{title}</h1></div>
      <ol className="checkout-steps" aria-label="Етапи оформлення">
        {steps.map((name, index) => { const number = index + 1; return <li key={name} className={number === step ? 'is-active' : number < step ? 'is-complete' : ''} aria-current={number === step ? 'step' : undefined}><span>{number < step ? '✓' : `0${number}`}</span><strong>{name}</strong></li>; })}
      </ol>
    </div>
  </section>;
}
