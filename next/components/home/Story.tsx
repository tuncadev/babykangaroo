import Icon from "@/components/storefront/Icon";
import type { Copy } from "@/lib/homepage-types";
import { responsive, SIZES } from '@/lib/image';

export default function Story({ c }: { c: Copy }) {
  return <>
<section className="section container inspiration" id="inspiration" aria-labelledby="inspiration-title"><div className="inspiration-photo"><img {...responsive(c["story.1"], SIZES.half)} alt={c["story.2"]} width="480" height="384" loading="lazy" /><span className="photo-note">{c["story.3"]}</span></div><div className="inspiration-copy"><span className="eyebrow">{c["story.4"]}</span><h2 id="inspiration-title">{c["story.5"]}<br />{c["story.6"]}<br /><span>{c["story.7"]}</span></h2><p>{c["story.8"]}</p><p>{c["story.9"]}</p><a href="#collection" data-category-link="room-beds" className="text-link">{c["story.10"]}<Icon name="arrow-up-right" /></a><Icon name="sparkles" className="story-sparkle" /></div></section>

  </>;
}
