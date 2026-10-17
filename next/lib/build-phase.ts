/**
 * True while `next build` prerenders pages. Releases are built on the developer machine, whose WordPress
 * is the local site, so nothing is fetched then: build pages are empty shells marked `bk-build` and the
 * release smoke test (deploy/server/release.sh) regenerates them from production before the switch.
 */
export function isBuildPhase(): boolean {
  return process.env.NEXT_PHASE === 'phase-production-build';
}
