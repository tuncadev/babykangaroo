import Icon from "@/components/storefront/Icon";
import type { Copy } from "@/lib/homepage-types";

export default function Manufacturer({ c }: { c: Copy }) {
  return <>
<section className="section container" id="manufacturer">
<div className="manufacturer">
<span className="eyebrow">{c["manufacturer.1"]}</span>
<div className="manufacturer-inner">
<h2>{c["manufacturer.2"]}<span>{c["manufacturer.3"]}</span>
<span className="manufacturer-period">{c["manufacturer.4"]}</span>
</h2>
<p>{c["manufacturer.5"]}<br />{c["manufacturer.6"]}</p>
<a className="circle-link" href="#collection" data-category-link="all" aria-label="Дивитися меблі Viorina Deko">
<Icon name="arrow-up-right" />
</a>
</div>
</div>
</section>

  </>;
}
