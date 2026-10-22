import Icon from "@/components/storefront/Icon";
import type { Copy } from "@/lib/homepage-types";
import { responsive, SIZES } from '@/lib/image';
import HeroImage from '@/components/storefront/HeroImage';

export default function Panorama({ c }: { c: Copy }) {
  return <>
<HeroImage className="panorama-image" {...responsive(c["panorama.1"], SIZES.half)} alt={c["panorama.2"]} width="1200" height="805" fetchPriority="high" />
<div className="panorama-shade"></div>
<div className="hero-content panorama-copy"><span className="eyebrow">{c["panorama.3"]}</span><h2>{c["panorama.4"]}<br />{c["panorama.5"]}<br /><em>{c["panorama.6"]}</em></h2><p>{c["panorama.7"]}<br />{c["panorama.8"]}</p><a className="button button-primary" href="#collection" data-category-link="room-beds">{c["panorama.9"]}<Icon name="arrow-up-right" /></a><span className="panorama-footnote">{c["panorama.10"]}</span></div>
<span className="panorama-tag"><Icon name="sparkles" />{c["panorama.11"]}</span>
<button className="hero-product-pin" data-quickview="bedroom"><span className="pin-plus"><Icon name="plus" /></span><span><small>{c["panorama.12"]}</small><strong>{c["panorama.13"]}</strong></span><Icon name="arrow-up-right" /></button>

  </>;
}
