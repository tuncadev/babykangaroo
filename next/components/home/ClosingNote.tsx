import Icon from "@/components/storefront/Icon";
import type { Copy } from "@/lib/homepage-types";

export default function ClosingNote({ c }: { c: Copy }) {
  return <>
<section className="section closing-note container">
<Icon name="sparkles" />
<h2>{c["closing-note.1"]}<br />{c["closing-note.2"]}<span>{c["closing-note.3"]}</span></h2>
<a href="#categories" className="button button-primary">{c["closing-note.4"]}<Icon name="arrow-up-right" />
</a>
</section>

  </>;
}
