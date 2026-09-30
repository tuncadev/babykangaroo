import Icon from "@/components/storefront/Icon";
import type { Copy } from "@/lib/homepage-types";

export default function ValuesStrip({ c }: { c: Copy }) {
  return <>
<div className="values-strip container"><span><Icon name="moon-star" />{c["values-strip.1"]}</span><span><Icon name="blocks" />{c["values-strip.2"]}</span><span><Icon name="armchair" />{c["values-strip.3"]}</span><span><Icon name="heart-handshake" />{c["values-strip.4"]}</span></div>

  </>;
}
