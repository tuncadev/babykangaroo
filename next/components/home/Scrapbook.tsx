import Icon from "@/components/storefront/Icon";
import type { Copy } from "@/lib/homepage-types";
import { responsive, SIZES } from '@/lib/image';

export default function Scrapbook({ c }: { c: Copy }) {
  return <>
<div className="scrapbook-art"><div className="scrapbook-outline" aria-hidden="true"></div><figure className="scrapbook-photo"><img {...responsive(c["scrapbook.1"], SIZES.half)} alt={c["scrapbook.2"]} width="900" height="900" loading="lazy" /><figcaption>{c["scrapbook.3"]}</figcaption></figure><span className="scrapbook-sticker"><Icon name="heart" /><span>{c["scrapbook.4"]}<br />{c["scrapbook.5"]}</span></span><span className="scrapbook-note">{c["scrapbook.6"]}<br />{c["scrapbook.7"]}</span></div>
<div className="hero-content scrapbook-copy"><span className="eyebrow">{c["scrapbook.8"]}</span><h2>{c["scrapbook.9"]}<br /><em>{c["scrapbook.10"]}</em><br />{c["scrapbook.11"]}</h2><p>{c["scrapbook.12"]}<br />{c["scrapbook.13"]}</p><button className="button button-dark" data-quickview="brooklyn">{c["scrapbook.14"]}<Icon name="arrow-up-right" /></button><a className="scrapbook-secondary" href="#collection" data-category-link="beds">{c["scrapbook.15"]}<Icon name="arrow-right" /></a></div>

  </>;
}
