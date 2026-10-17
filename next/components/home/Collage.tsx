import Icon from "@/components/storefront/Icon";
import type { Copy } from "@/lib/homepage-types";
import { responsive, SIZES } from '@/lib/image';

export default function Collage({ c }: { c: Copy }) {
  return <>
<div className="collage-photo collage-photo--left"><img {...responsive(c["collage.1"], SIZES.half)} alt={c["collage.2"]} width="480" height="384" loading="lazy" /><span>{c["collage.3"]}</span></div>
<div className="hero-content collage-copy"><span className="eyebrow">{c["collage.4"]}</span><Icon name="sparkles" className="collage-flower" /><h2>{c["collage.5"]}<br />{c["collage.6"]}<br /><em>{c["collage.7"]}</em></h2><p>{c["collage.8"]}<br />{c["collage.9"]}<br />{c["collage.10"]}</p><a className="button button-dark" href="#categories">{c["collage.11"]}<Icon name="arrow-up-right" /></a><span className="collage-bottom">{c["collage.12"]}</span></div>
<div className="collage-photo collage-photo--right"><img {...responsive(c["collage.13"], SIZES.half)} alt={c["collage.14"]} width="1200" height="805" loading="lazy" /><span>{c["collage.15"]}</span></div>

  </>;
}
