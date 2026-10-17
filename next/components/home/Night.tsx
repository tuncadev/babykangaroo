import Icon from "@/components/storefront/Icon";
import type { Copy } from "@/lib/homepage-types";
import { responsive, SIZES } from '@/lib/image';

export default function Night({ c }: { c: Copy }) {
  return <>
<div className="hero-content night-copy"><span className="eyebrow">{c["night.1"]}</span><h2>{c["night.2"]}<br /><em>{c["night.3"]}</em><br />{c["night.4"]}</h2><p>{c["night.5"]}<br />{c["night.6"]}<br />{c["night.7"]}</p><button className="button" data-quickview="malyatko">{c["night.8"]}<Icon name="arrow-up-right" /></button></div>
<div className="night-art"><div className="night-orbit" aria-hidden="true"></div><Icon name="moon-star" className="night-moon" /><figure><img {...responsive(c["night.9"], SIZES.half)} alt={c["night.10"]} width="480" height="322" loading="lazy" /><figcaption><span>{c["night.11"]}</span><strong>{c["night.12"]}</strong><button data-quickview="malyatko" aria-label="Переглянути крісло Малятко"><Icon name="arrow-up-right" /></button></figcaption></figure><span className="night-note">{c["night.13"]}</span></div>

  </>;
}
