import Icon from "@/components/storefront/Icon";
import type { Copy } from "@/lib/homepage-types";
import { responsive, SIZES } from '@/lib/image';

export default function Spotlight({ c }: { c: Copy }) {
  return <>
<div className="spotlight-heading"><span className="eyebrow">{c["spotlight.1"]}</span><span className="spotlight-edition">{c["spotlight.2"]}</span></div>
<div className="spotlight-layout"><div className="hero-content spotlight-copy"><h2>{c["spotlight.3"]}<br />{c["spotlight.4"]}<br /><em>{c["spotlight.5"]}</em></h2><p>{c["spotlight.6"]}<br />{c["spotlight.7"]}<br />{c["spotlight.8"]}</p><button className="button button-dark" data-quickview="sofia">{c["spotlight.9"]}<Icon name="arrow-up-right" /></button></div><div className="spotlight-art"><span className="spotlight-word" aria-hidden="true">{c["spotlight.10"]}</span><img {...responsive(c["spotlight.11"], SIZES.half)} alt={c["spotlight.12"]} width="900" height="720" loading="lazy" /><span className="spotlight-label"><Icon name="heart" />{c["spotlight.13"]}</span><div className="spotlight-caption"><span>{c["spotlight.14"]}<br />{c["spotlight.15"]}</span><a href="#collection" data-category-link="beds" aria-label="Переглянути всі ліжка"><Icon name="arrow-up-right" /></a></div></div></div>

  </>;
}
