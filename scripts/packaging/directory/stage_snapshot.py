"""Offline Nova Poshta snapshot admission proof. No network, WordPress, or production database."""
import hashlib
import re
from decimal import Decimal
import json
import sqlite3
from datetime import datetime, timedelta, timezone
from uuid import UUID

CATEGORIES = ("PostBranch", "CargoBranch", "Postomat")
MAX_AGE = timedelta(hours=36)

SCHEMA = """
CREATE TABLE snapshot (
  digest TEXT PRIMARY KEY,
  checked_at TEXT NOT NULL,
  count INTEGER NOT NULL CHECK(count > 0)
);
CREATE TABLE branch (
  digest TEXT NOT NULL REFERENCES snapshot(digest),
  numeric_id INTEGER NOT NULL, legacy_ref TEXT NOT NULL,
  city_id INTEGER NOT NULL, city_ref TEXT NOT NULL, category TEXT NOT NULL,
  per_parcel_g INTEGER CHECK(per_parcel_g IS NULL OR per_parcel_g > 0), total_g INTEGER CHECK(total_g IS NULL OR total_g > 0),
  long_mm INTEGER NOT NULL, middle_mm INTEGER NOT NULL, short_mm INTEGER NOT NULL,
  PRIMARY KEY (digest, numeric_id), UNIQUE (digest, legacy_ref)
);
CREATE TABLE capture (
  capture_id TEXT PRIMARY KEY,
  checked_at TEXT NOT NULL,
  digest TEXT NOT NULL REFERENCES snapshot(digest),
  UNIQUE (capture_id, digest)
);
CREATE TABLE cap_evidence (
  capture_id TEXT NOT NULL REFERENCES capture(capture_id),
  numeric_id INTEGER NOT NULL, legacy_ref TEXT NOT NULL,
  city_id INTEGER NOT NULL, city_ref TEXT NOT NULL,
  piece_source TEXT, piece_observed_at TEXT, piece_raw_kg TEXT, piece_response_digest TEXT, piece_g INTEGER,
  total_source TEXT, total_observed_at TEXT, total_raw_kg TEXT, total_response_digest TEXT, total_g INTEGER,
  PRIMARY KEY (capture_id, numeric_id), UNIQUE (capture_id, legacy_ref)
);
CREATE TABLE active (
  slot INTEGER PRIMARY KEY CHECK(slot = 1),
  digest TEXT NOT NULL REFERENCES snapshot(digest),
  generation TEXT NOT NULL,
  FOREIGN KEY (generation, digest) REFERENCES capture(capture_id, digest)
);
"""

class Rejected(ValueError):
    """The candidate cannot replace the previous active staging fixture."""

def integer(v, label):
    if type(v) is not int or v < 1:
        raise Rejected(label)
    return v

def uuid(v, label):
    try:
        if not isinstance(v, str) or str(UUID(v)) != v or UUID(v).int == 0:
            raise ValueError
    except ValueError as exc:
        raise Rejected(label) from exc
    return v

def utc(v):
    try:
        d = datetime.fromisoformat(v)
        if d.utcoffset() != timedelta(0):
            raise ValueError
        return d
    except (TypeError, ValueError) as exc:
        raise Rejected("capture must have an explicit UTC timestamp") from exc

def digest(rows):
    return hashlib.sha256(json.dumps(rows, separators=(",", ":"), ensure_ascii=True).encode()).hexdigest()

def reference_now(value):
    if value is None:
        return datetime.now(timezone.utc)
    if not isinstance(value, datetime):
        raise Rejected("reference time must be timezone-aware")
    try:
        if value.utcoffset() is None:
            raise Rejected("reference time must be timezone-aware")
        return value.astimezone(timezone.utc)
    except Rejected:
        raise
    except (TypeError, ValueError, OverflowError) as exc:
        raise Rejected("invalid reference time") from exc

def stamp(value):
    """Canonical UTC strings only; lexical comparisons are otherwise offset-dependent."""
    return reference_now(value).isoformat(timespec="microseconds")

def exact_grams(raw_kg):
    if type(raw_kg) is int:
        raw_kg = str(raw_kg)
    if not isinstance(raw_kg, str) or not re.fullmatch(r"(0|[1-9][0-9]{0,8})(?:\.[0-9]{1,3})?", raw_kg):
        return None
    grams = int(Decimal(raw_kg) * 1000)
    return grams if grams > 0 else None

def cap_evidence(row, kind, source, checked, now, capture_id, identity):
    """An envelope contract for a real collector, not authentication of caller-supplied JSON."""
    value_key = "per_parcel_g" if kind == "piece" else "total_g"
    evidence, declared_source = row.get(kind + "_evidence"), row.get(kind + "_source")
    envelope = row.get(kind + "_provenance")
    if evidence == "unknown" and value_key in row and row[value_key] is None and kind + "_source" in row and declared_source is None and kind + "_provenance" in row and envelope is None:
        return None, (None, None, None, None, None)
    if evidence != "verified" or declared_source != source:
        raise Rejected("contradictory " + kind + " cap evidence")
    grams = integer(row.get(value_key), "unknown " + kind + " cap")
    if not isinstance(envelope, dict) or envelope.get("source") != source or envelope.get("origin") != "direct-carrier-response":
        raise Rejected("missing direct " + kind + " cap provenance")
    if envelope.get("capture_id") != capture_id or envelope.get("identity") != identity:
        raise Rejected("conflicting " + kind + " cap capture or branch identity")
    observed = utc(envelope.get("observed_at"))
    if observed > checked or observed > now or now - observed > MAX_AGE:
        raise Rejected("stale or future " + kind + " cap evidence")
    raw_kg = envelope.get("raw_kg")
    if type(raw_kg) is int:
        raw_kg = str(raw_kg)
    if exact_grams(raw_kg) is None:
        raise Rejected("invalid exact " + kind + " kg evidence")
    if exact_grams(raw_kg) != grams:
        raise Rejected("conflicting " + kind + " raw and normalized mass")
    response_digest = envelope.get("response_sha256")
    if not isinstance(response_digest, str) or not re.fullmatch(r"[0-9a-f]{64}", response_digest):
        raise Rejected("missing " + kind + " raw response digest")
    return grams, (source, stamp(observed), raw_kg, response_digest, grams)

def normalized(scan, now, *, categories=CATEGORIES, settlement_id=None):
    now = reference_now(now)
    checked = utc(scan.get("at"))
    if checked > now or now - checked > MAX_AGE:
        raise Rejected("stale or future capture")
    capture_id = scan.get("capture_id")
    if not isinstance(capture_id, str) or not capture_id:
        raise Rejected("missing capture ID")
    groups = scan.get("groups", {})
    if set(groups) != set(categories):
        raise Rejected("capture does not cover every required carrier category")
    out, evidence_rows, ids, refs = [], [], set(), set()
    city_ids, city_refs = {}, {}
    for cat in categories:
        pages = groups[cat]
        if not isinstance(pages, list) or not pages:
            raise Rejected("missing pages")
        first = pages[0]
        total = integer(first.get("total"), "missing total")
        page_size = integer(first.get("per_page"), "invalid page size")
        page_count = (total + page_size - 1) // page_size
        if len(pages) != page_count:
            raise Rejected("partial capture")
        for i, p in enumerate(pages, 1):
            if (p.get("page"), p.get("last_page"), p.get("per_page"), p.get("total")) != (i, page_count, page_size, total):
                raise Rejected("pagination changed")
            # Scope is stamped by the collector, never inferred from a missing response flag.
            scope = {"country": "UA", "category": cat, "status": "Working", "prohibitedIssuance": False}
            if settlement_id is not None:
                scope["settlement_id"] = settlement_id
            if p.get("scope") != scope:
                raise Rejected("receiving, country or settlement scope differs")
            rows = p.get("rows")
            if not isinstance(rows, list) or len(rows) != min(page_size, total - (i - 1) * page_size):
                raise Rejected("page count differs")
            for r in rows:
                rid = integer(r.get("id"), "invalid carrier ID")
                ref = uuid(r.get("ref"), "missing InternetAddress Ref")
                if rid in ids or ref in refs:
                    raise Rejected("duplicate or conflicting branch identity")
                ids.add(rid)
                refs.add(ref)
                if r.get("category") != cat or r.get("status") != "Working" or r.get("receives") is not True or r.get("country") != "UA":
                    raise Rejected("unverified branch type, status or receiving eligibility")
                city = integer(r.get("city_id"), "missing canonical city")
                if settlement_id is not None and city != settlement_id:
                    raise Rejected("row is outside the requested settlement")
                cr = uuid(r.get("city_ref"), "missing legacy city Ref")
                if city_ids.setdefault(city, cr) != cr or city_refs.setdefault(cr, city) != city:
                    raise Rejected("conflicting settlement crosswalk")
                # Dimensions and both weight fields must be positively known in the normalized record.
                if not isinstance(r.get("mm"), list) or len(r["mm"]) != 3:
                    raise Rejected("missing receiving dimensions")
                dims = sorted((integer(x, "unknown receiving dimension") for x in r["mm"]), reverse=True)
                identity = {"numeric_id": rid, "legacy_ref": ref, "city_id": city, "city_ref": cr}
                piece, piece_proof = cap_evidence(r, "piece", "v1.maxWeightPlaceRecipient", checked, now, capture_id, identity)
                total_g, total_proof = cap_evidence(r, "total", "legacy.TotalMaxWeightAllowed", checked, now, capture_id, identity)
                out.append((rid, ref, city, cr, cat, piece, total_g, *dims))
                evidence_rows.append((capture_id, rid, ref, city, cr, *piece_proof, *total_proof))
    return checked, sorted(out), sorted(evidence_rows)


def fixture_db():
    # This tool deliberately cannot target a path or any existing database.
    db = sqlite3.connect(":memory:")
    db.execute("PRAGMA foreign_keys=ON")
    db.create_function("exact_grams", 1, exact_grams, deterministic=True)
    db.executescript(SCHEMA)
    return db

def matching_captures(first, second, now, **scope):
    ta, left, left_evidence = normalized(first, now, **scope)
    tb, right, right_evidence = normalized(second, now, **scope)
    capture_ids = (first.get("capture_id"), second.get("capture_id"))
    if tb <= ta or any(not isinstance(x, str) or not x for x in capture_ids) or capture_ids[0] == capture_ids[1]:
        raise Rejected("captures must be distinct and ordered")
    sha = digest(left)
    if sha != digest(right):
        raise Rejected("normalized carrier captures disagree")
    for a, b in zip(left_evidence, right_evidence):
        # Same values are expected; their direct observations must be independently timed.
        # Null proofs remain held and have no freshness to reaffirm.
        for at_index in (6, 11):
            if a[at_index] is not None and utc(b[at_index]) <= utc(a[at_index]):
                raise Rejected("cap observations must be independent and ordered")
    return ta, tb, left, capture_ids, sha, left_evidence, right_evidence

def review_settlement(first, second, *, settlement_id, categories, now=None):
    """Admit bounded evidence only. There is intentionally no database argument."""
    city = integer(settlement_id, "missing settlement scope")
    raw = tuple(categories)
    cats = tuple(cat for cat in CATEGORIES if cat in raw)
    if not cats or len(cats) != len(raw):
        raise Rejected("invalid settlement category scope")
    now = reference_now(now)
    _, tb, rows, _, sha, _, _ = matching_captures(first, second, now, categories=cats, settlement_id=city)
    return {"scope": "settlement-evidence-only", "settlement_id": city, "categories": cats,
            "digest": digest([city, cats, sha]), "row_count": len(rows), "checked_at": stamp(tb),
            "held_count": sum(row[5] is None or row[6] is None for row in rows), "committed": False}

def active_generation(db):
    """Read once before starting a pair of carrier captures; None means no active admission."""
    row = db.execute("SELECT active.generation, capture.digest FROM active LEFT JOIN snapshot ON snapshot.digest=active.digest LEFT JOIN capture ON capture.capture_id=active.generation AND capture.digest=active.digest AND capture.checked_at=snapshot.checked_at WHERE active.slot=1").fetchone()
    if row and row[1] is None:
        raise Rejected("active admission pointer inconsistent")
    return row[0] if row else None


def publish(db, first, second, now=None, *, expected_generation):
    """Publish only if the admission observed before capture is still current."""
    now = reference_now(now)
    ta, tb, left, capture_ids, sha, left_evidence, right_evidence = matching_captures(first, second, now)
    eligible = sum(row[5] is not None and row[6] is not None for row in left)
    if not eligible:
        raise Rejected("no verifiable rows for the staging checkout fixture")
    with db:
        db.execute("BEGIN IMMEDIATE")
        if active_generation(db) != expected_generation:
            raise Rejected("active admission advanced; recapture required")
        prev = db.execute("SELECT snapshot.checked_at FROM active JOIN snapshot USING(digest)").fetchone()
        if (prev and ta <= utc(prev[0])) or db.execute("SELECT 1 FROM capture WHERE capture_id IN (?,?)", capture_ids).fetchone():
            raise Rejected("stale or replayed publication")
        # A branch missing from the active generation does not relinquish either identifier.
        prior = db.execute("SELECT DISTINCT numeric_id, legacy_ref FROM branch").fetchall()
        prior_by_id = dict(prior)
        prior_by_ref = {ref: rid for rid, ref in prior}
        if len(prior_by_id) != len(prior) or len(prior_by_ref) != len(prior):
            raise Rejected("stored branch crosswalk conflicts")
        if any(prior_by_id.get(rid, ref) != ref or prior_by_ref.get(ref, rid) != rid for rid, ref, *_ in left):
            raise Rejected("branch crosswalk changed without review")
        # Settlement IDs are a separate namespace. Retain both sides even if a
        # settlement has no points in the active generation.
        prior_cities = db.execute("SELECT DISTINCT city_id, city_ref FROM branch").fetchall()
        city_by_id = dict(prior_cities)
        city_by_ref = {ref: cid for cid, ref in prior_cities}
        if len(city_by_id) != len(prior_cities) or len(city_by_ref) != len(prior_cities):
            raise Rejected("stored settlement crosswalk conflicts")
        if any(city_by_id.get(cid, ref) != ref or city_by_ref.get(ref, cid) != cid
               for _, _, cid, ref, *_ in left):
            raise Rejected("historical settlement crosswalk changed without review")
        if db.execute("SELECT 1 FROM snapshot WHERE digest = ?", (sha,)).fetchone():
            db.execute("UPDATE snapshot SET checked_at=? WHERE digest=?", (stamp(tb), sha))
        else:
            db.execute("INSERT INTO snapshot VALUES (?, ?, ?)", (sha, stamp(tb), len(left)))
            db.executemany("INSERT INTO branch VALUES (?,?,?,?,?,?,?,?,?,?,?)", [(sha, *row) for row in left])
        db.executemany("INSERT INTO capture VALUES (?, ?, ?)", [(capture_ids[0], stamp(ta), sha), (capture_ids[1], stamp(tb), sha)])
        db.executemany("INSERT INTO cap_evidence VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", left_evidence + right_evidence)
        cap_rows = db.execute("SELECT * FROM cap_evidence WHERE capture_id IN (?,?) ORDER BY capture_id,numeric_id", capture_ids).fetchall()
        if cap_rows != sorted(left_evidence + right_evidence):
            raise Rejected("staging cap provenance readback does not match the candidate")
        got = db.execute("SELECT numeric_id, legacy_ref, city_id, city_ref, category, per_parcel_g, total_g, long_mm, middle_mm, short_mm FROM branch WHERE digest=? ORDER BY numeric_id", (sha,)).fetchall()
        if len(got) != len(left) or digest(got) != sha:
            raise Rejected("staging readback does not match the candidate")
        db.execute("INSERT INTO active VALUES (1, ?, ?) ON CONFLICT(slot) DO UPDATE SET digest=excluded.digest, generation=excluded.generation", (sha, capture_ids[1]))
    # A repeated digest can represent a different admission; read back both under one lookup.
    active = db.execute("SELECT active.digest, active.generation FROM active JOIN snapshot ON snapshot.digest=active.digest JOIN capture ON capture.capture_id=active.generation AND capture.digest=active.digest AND capture.checked_at=snapshot.checked_at WHERE slot=1").fetchone()
    if active != (sha, capture_ids[1]):
        raise Rejected("staging activation not confirmed")
    return {"target": "ephemeral-sqlite-fixture", "generation": capture_ids[1], "digest": sha, "row_count": len(left), "eligible_count": eligible, "held_count": len(left)-eligible, "checked_at": stamp(tb), "committed": True}


_ELIGIBLE_FROM = """
    FROM branch JOIN active USING(digest) JOIN snapshot USING(digest)
      JOIN capture ON capture.capture_id=active.generation AND capture.digest=active.digest AND capture.checked_at=snapshot.checked_at
      JOIN cap_evidence ON cap_evidence.capture_id=active.generation
        AND cap_evidence.numeric_id=branch.numeric_id AND cap_evidence.legacy_ref=branch.legacy_ref
        AND cap_evidence.city_id=branch.city_id AND cap_evidence.city_ref=branch.city_ref
    WHERE snapshot.checked_at BETWEEN ?1 AND ?2 AND branch.city_ref=?
      AND cap_evidence.piece_source='v1.maxWeightPlaceRecipient'
      AND cap_evidence.total_source='legacy.TotalMaxWeightAllowed'
      AND cap_evidence.piece_observed_at BETWEEN ?1 AND ?2
      AND cap_evidence.total_observed_at BETWEEN ?1 AND ?2
      AND branch.per_parcel_g IS NOT NULL AND branch.total_g IS NOT NULL
      AND cap_evidence.piece_g=branch.per_parcel_g AND cap_evidence.total_g=branch.total_g
      AND exact_grams(cap_evidence.piece_raw_kg)=branch.per_parcel_g
      AND exact_grams(cap_evidence.total_raw_kg)=branch.total_g
      AND length(cap_evidence.piece_response_digest)=64 AND cap_evidence.piece_response_digest NOT GLOB '*[^0-9a-f]*'
      AND length(cap_evidence.total_response_digest)=64 AND cap_evidence.total_response_digest NOT GLOB '*[^0-9a-f]*'
      AND branch.per_parcel_g>=? AND branch.total_g>=?
      AND long_mm>=? AND middle_mm>=? AND short_mm>=?
"""


def _eligibility_bounds(city_ref, piece_g, total_g, dimensions_mm, now):
    now = reference_now(now)
    city_ref = uuid(city_ref, "invalid checkout city reference")
    if len(dimensions_mm) != 3:
        raise Rejected("parcel dimensions missing")
    dims = sorted((integer(x, "invalid parcel dimension") for x in dimensions_mm), reverse=True)
    piece_g = integer(piece_g, "invalid parcel mass")
    total_g = integer(total_g, "invalid shipment mass")
    if total_g < piece_g:
        raise Rejected("shipment mass smaller than one parcel")
    return (stamp(now - MAX_AGE), stamp(now), city_ref, piece_g, total_g, *dims)


def eligible_lookup(db, city_ref, legacy_ref, *, piece_g, total_g, dimensions_mm, now=None):
    """Validate exact city and branch against the current generation, not a picker receipt."""
    ref = uuid(legacy_ref, "invalid checkout branch reference")
    bounds = _eligibility_bounds(city_ref, piece_g, total_g, dimensions_mm, now)
    return db.execute("SELECT branch.numeric_id " + _ELIGIBLE_FROM + " AND branch.legacy_ref=?", (*bounds, ref)).fetchone()


def eligible_page(db, city_ref, *, piece_g, total_g, dimensions_mm, size=20, cursor=None, now=None):
    """Return a page and continuation from one read; restart if the directory or scope changed."""
    if type(size) is not int or not 1 <= size <= 50:
        raise Rejected("invalid page size")
    bounds = _eligibility_bounds(city_ref, piece_g, total_g, dimensions_mm, now)
    scope = digest(bounds[2:])
    after_id = 0
    if cursor is not None:
        if not isinstance(cursor, (tuple, list)) or len(cursor) != 3:
            raise Rejected("invalid pagination cursor")
        generation, cursor_scope, after_id = cursor
        if (not isinstance(generation, str) or not generation or cursor_scope != scope
                or type(after_id) is not int or not 1 <= after_id < 2**63):
            raise Rejected("invalid pagination cursor for this selection")
    rows = db.execute(
        "WITH page AS (SELECT branch.numeric_id, branch.legacy_ref " + _ELIGIBLE_FROM +
        " AND branch.numeric_id>? ORDER BY branch.numeric_id LIMIT ?) "
        "SELECT active.generation, page.numeric_id, page.legacy_ref "
        "FROM active LEFT JOIN page ON 1=1 WHERE active.slot=1 ORDER BY page.numeric_id",
        (*bounds, after_id, size + 1)
    ).fetchall()
    current = rows[0][0] if rows else None
    if cursor is not None and current != generation:
        raise Rejected("directory changed; restart pagination")
    items = [(rid, ref) for _, rid, ref in rows if rid is not None]
    has_more = len(items) > size
    return {"items": items[:size], "has_more": has_more,
            "next_cursor": (current, scope, items[size - 1][0]) if has_more else None}
