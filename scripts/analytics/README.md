# BabyKangaroo storefront measurement

Use three separate sources. Do not sum them or expect identical totals.

| Source | What it answers | What it does not prove |
| --- | --- | --- |
| WordPress Insights | Anonymous tracked landings, successful add-to-cart actions, and source and creative attribution | Unique humans, all visits, or collected money |
| WooCommerce plus payment/carrier evidence | Orders placed, confirmed payment, cancellations/refunds and COD settlement when evidenced | Marketing attribution for untagged or unmeasured orders |
| Search Console and consented GA4/Meta | Google search discovery and vendor-specific marketing measurement | Complete store traffic or actual settlement |

Use stable lower-case tags on each external campaign link: `utm_source` for the platform, `utm_medium` for the channel (for example, `social` or `paid_social`), `utm_campaign` for the initiative, and `utm_content` for the specific creative or placement. No names, email addresses, tokens or customer/order identifiers in tags. Tagged arrivals may replace the current tab's source; internal and payment-return navigation must not create a new acquisition. Do not introduce tracking identifiers or change consent to increase counts.

A product cart action counts only after a successful Store API add. Product counters and source-attributed counters answer different questions: an accepted but unattributed cart may only appear in the former. Tracked visits are arrivals, not people. Count orders placed once per Woo order and reconcile reversals separately. Show unpaid transfers and accepted COD as orders, not confirmed payment; show COD settlement only when collection is evidenced. The existing vendor `purchase` event represents eligible order results, including accepted and bank-transfer outcomes, not confirmed revenue. An online buyer who does not return to the result page can be missed by that vendor event. Do not use it as the financial total or as proof of payment.

## Health and release checks

- Report completed UTC storefront days against the previous like-for-like period; label vendor reporting dates and keep bots separate. An unavailable source is unknown, not zero.
- A successful Next API response does not prove Insights ingestion. WordPress reports how many events it actually applied and explicitly marks disabled/excluded collection as skipped. The Next log marker `[bk-insights] funnel delivery` distinguishes an HTTP failure, an invalid/incomplete receipt or an unavailable upstream. The marker contains no payload or tag. Do not automatically retry an ambiguous or partial write: counters can otherwise double.
- Regression: using a synthetic tagged product in an isolated environment, delay the visit acknowledgment, click the actual Add to Cart button, verify the same creative arrives in the Store API source and Insights cart event, then release the visit and verify both report counters. Repeat with a query-only tag change, the same tag again, and a storage failure. Use the recorded result, not HTTP status alone.
- Run `php scripts/analytics/test-ingestion.php` and `(cd next && node --test scripts/visit-attribution.test.cjs)` for the narrower receipt and source contracts. These are not a live ingestion check.
- Before increasing ad spend, validate a controlled visit/cart from browser through report readback; verify the correct Search Console property and GA4 stream; check that analytics and marketing consent do what they say. Keep orders placed and confirmed payment separate before using reported revenue for ad decisions. Never send synthetic production purchases or trigger actual payments, fulfillment or customer notifications to validate measurement.
