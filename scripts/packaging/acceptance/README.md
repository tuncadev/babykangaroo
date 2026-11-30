# Disposable checkout and attribution acceptance

This runbook and [fixture manifest](fixture-manifest.json) record the independently verified OZG-60 checkout. They are a reconstruction reference, **not a runnable browser harness**. The working harness lived in scratch space and depended on local package, permission, and build paths outside Git. Do not copy the raw scratch tree into the repository.

## Prerequisites and source identity

- Use an explicitly authorized local machine with Linux user/network/mount/PID namespaces, unshare and bwrap. Stop if permissions deny those capabilities. A host browser, bridge, host network or public tunnel is not a substitute. The reference used Node 26, PHP 8.5 with mysqli/mysqlnd, Python 3, MySQL 8.4.13 and headless Chrome.
- Use trusted offline code-only WordPress 7.1.4, WooCommerce 11.2.1 and WPGraphQL 2.26.0 and a minimal fixture theme. Build standalone Next.js 16.4.6 from the locked dependencies with a trusted offline cache. Record application source revisions and digests of the actual artifacts. The reference combined OZG-62 attribution, OZG-63 packed shipping and OZG-65 dependency changes; exact source revisions are in the manifest. The manifest is not an artifact checksum.
- Copy only reviewed application code and explicit fixtures. Reject symlinks escaping the allowlist, local configurations, environment files, database exports, uploads, credentials and profiles. Load the tracked packing, directory and order hooks, the site's UA checkout-address rules, and Sources, Filters and OrderAttribution. Do not load the real payment or carrier plugins. Use synthetic city and directory adapters and a registered zero-cost local Woo shipping method with the same method identifier.

## Fail-closed isolation and opt-in

1. Create a new mode-0700 scratch directory and a fresh database with no host defaults, TCP, MySQLX, event scheduler, local infile or file export/import. Generate a unique synthetic DB identity and narrowly scoped app login. The tested host could not finish MySQL initialization *inside* the app mount namespace. Its safe split setup starts a fresh socket-only process outside and bind-mounts **only its private socket** into the app sandbox. Never expose its datadir, any host socket or credentials.
2. Assert the exact per-run DB identity via that socket, that only loopback exists, and that both IPv4 and IPv6 default routes are absent. Hide host home, host database and engine sockets, browser profile and credential stores. Only the three loopback origins in the manifest may be used; the browser debug endpoint stays inside. Start both apps and the browser there. A configured guard is not evidence until tested.
3. Install a blank private WordPress. Disable automatic updates, cron, standard Woo emails, and remote HTTP/mail as independent controls. Verify carrier, payment, SMS, fiscal, mail and external HTTP denial probes before test actions; record baseline counters. No real providers or callbacks are configured. Use only fresh synthetic products and fixture.invalid contact data.
4. Keep checkout denied in normal picker and delivery UI modes. In an **explicitly enabled synthetic-order run only**, set the packed gate in the scratch DB. Verify checkout denies without a permit. Allow one request per expected case, bound to the fresh run nonce, exact synthetic cart-token hash, one allowlisted freight product and quantity, synthetic email and note, exact branch/city, and fixture-only payment adapter. Consume each permit before dispatch. Deny missing, mismatched or replayed permits. Independently allow only the positive case and expected freight line into the fake adapter. It can write a local no-charge marker and leave the order unpaid/on-hold; it cannot perform payment. Stop on any guard failure.
5. Stop the browser and both app servers. Shut down and reap the exact captured database process, verify socket and scratch files are gone, and delete only the newly allocated directory. Keep sanitized versions, revisions and counts rather than SQL exports, auth tokens, raw logs or contact details.

## Expected evidence

| Slice | Observed pass condition |
| --- | --- |
| Picker and real delivery form | Freight and volumetric cases show only freight. Compact case supports all four synthetic branches and can search/select the locker. Unknown dimensions disable the branch picker and show a clear message. Back to cart works. |
| Delayed attribution | Real browser session marker appears while the visit request is held. The order-mode harness passes that marker through the real cart API; it does not claim the product-page add button was exercised. The held visit is fulfilled locally with a synthetic failure. |
| Ordinary rejection | Real checkout responds 400; zero reportable orders and zero fake payment calls. This Woo version materialized **one transient checkout-draft** before validation. Count drafts explicitly and do not describe the result as zero database rows. |
| Freight order and report | Real checkout responds 200; exactly one unpaid on-hold fixture order and one no-charge adapter call. Verify freight branch and Woo UTM metadata, plus the actual order attribution report and post totals for the manifest key, with the analytics response still held. |
| Safety | Two one-shot admissions consumed in order mode. Provider counters unchanged during tests, no external browser or provider traffic, all fixture processes and data cleaned up. |

## Tracked component checks

From repository root with PHP PDO SQLite and the locked Next dependencies already installed offline:

    php scripts/packaging/test-branch-eligibility.php
    php scripts/packaging/test-branch-checkout.php
    (cd next && node --test scripts/nova-poshta-branches.test.cjs scripts/visit-attribution.test.cjs)

These are repository-contained rule, Woo/SQLite and Next mocks. They do not start Chrome and WordPress, place a Store API order, or prove an actual reporting row.

## Portability gap

The scratch harness has split DB/namespace startup, blank WordPress setup, deny hooks, fixture gateways, Chrome DevTools driving and CLI report scripts. It pins local binary locations, exact Git worktrees, a local build artifact and an approved host privilege path. A portable executable still needs a reviewed fixture asset allowlist, verifiable artifact digests, explicit capability checks, order mode off by default and failure-path teardown tests. This runbook does not automate those checks. Synthetic acceptance is not evidence of current packing completeness, directory freshness or mini-branch coverage and is not authorization to enable the real packed gate.
