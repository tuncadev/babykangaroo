"""Compare saved Google feed XML from the same catalog snapshot; no network or writes."""

import argparse
import json
from collections import defaultdict
from urllib.parse import parse_qs, urlsplit
from xml.etree import ElementTree

GOOGLE = "{http://base.google.com/ns/1.0}"
MAX_BYTES = 16_000_000


def val(node, key):
    return (node.findtext(GOOGLE + key) or "").strip()


def read(path):
    with open(path, "rb") as stream:
        content = stream.read(MAX_BYTES + 1)
    if len(content) > MAX_BYTES:
        raise ValueError("oversized XML")
    xml = content.decode("utf-8-sig")
    if "<!DOCTYPE" in xml.upper() or "\0" in xml:
        raise ValueError("unexpected XML declaration or encoding")
    items = {}
    for item in ElementTree.fromstring(xml).findall("./channel/item"):
        offer_id = val(item, "id")
        if not offer_id or offer_id in items:
            raise ValueError("missing or duplicate offer ID")
        items[offer_id] = item
    if not items:
        raise ValueError("empty feed")
    return items


def manifest(path):
    with open(path, "rb") as stream:
        content = stream.read(MAX_BYTES + 1)
    if len(content) > MAX_BYTES:
        raise ValueError("oversized variant manifest")

    def unique_pairs(pairs):
        ids = {}
        for offer, variant in pairs:
            if not offer or offer in ids or type(variant) is not int or variant < 1:
                raise ValueError("invalid or duplicate manifest entry")
            ids[offer] = variant
        return ids

    ids = json.loads(content.decode("utf-8-sig"), object_pairs_hook=unique_pairs)
    if not isinstance(ids, dict):
        raise ValueError("expected a JSON object mapping feed offer IDs to Woo variation IDs")
    return ids


def compare(before, after, expected_ids, expected_origin):
    if before.keys() != after.keys():
        raise ValueError(f"offer IDs differ: {len(before.keys() - after.keys())} missing, "
                         f"{len(after.keys() - before.keys())} added")
    origin = urlsplit(expected_origin)
    if (origin.scheme != "https" or not origin.hostname or origin.username is not None
            or origin.password is not None or origin.path not in ("", "/")
            or origin.query or origin.fragment):
        raise ValueError("expected an HTTPS origin without credentials, path, query, or fragment")
    variant_offers = {offer for offer, row in before.items() if val(row, "item_group_id")}
    if expected_ids.keys() != variant_offers:
        raise ValueError(f"manifest coverage differs: {len(variant_offers - expected_ids.keys())} missing, "
                         f"{len(expected_ids.keys() - variant_offers)} unexpected")
    groups = defaultdict(list)
    for offer_id, old in before.items():
        new = after[offer_id]
        for key in ("item_group_id", "price", "availability"):
            if val(old, key) != val(new, key):
                raise ValueError(f"{key} changed for {offer_id}")
        original, candidate = (urlsplit(val(item, "link")) for item in (old, new))
        if (candidate.scheme, candidate.netloc) != (origin.scheme, origin.netloc) or candidate.fragment:
            raise ValueError(f"unexpected landing origin or fragment for {offer_id}")
        if candidate.path != original.path or not candidate.path.startswith("/product/"):
            raise ValueError(f"unexpected landing path for {offer_id}")
        group = val(new, "item_group_id")
        if not group:
            if candidate.query != original.query or new.findall(GOOGLE + "variant_option"):
                raise ValueError(f"standalone offer changed: {offer_id}")
            continue
        variation_id = parse_qs(candidate.query, keep_blank_values=True).get("v", [])
        if len(variation_id) != 1 or not variation_id[0].isascii() or not variation_id[0].isdigit() or int(variation_id[0]) < 1:
            raise ValueError(f"missing or invalid linked variant for {offer_id}")
        if int(variation_id[0]) != expected_ids[offer_id]:
            raise ValueError(f"linked variant does not match Woo catalog for {offer_id}")
        pairs = [(val(pair, "name"), val(pair, "value")) for pair in new.findall(GOOGLE + "variant_option")]
        if any(not name or not value for name, value in pairs) or len(dict(pairs)) != len(pairs):
            raise ValueError(f"invalid option pairs for {offer_id}")
        groups[group].append((int(variation_id[0]), tuple(sorted(pairs)), val(new, "item_group_title")))
    for group, rows in groups.items():
        if len({row[0] for row in rows}) != len(rows):
            raise ValueError(f"duplicate linked variant in group {group}")
        with_options = [row for row in rows if row[1]]
        if not with_options:
            continue
        if (len(with_options) != len(rows) or any(not row[2] for row in rows)
                or len({row[2] for row in rows}) != 1
                or len({tuple(name for name, _ in row[1]) for row in rows}) != 1
                or len({row[1] for row in rows}) != len(rows)):
            raise ValueError(f"inconsistent option schema or duplicate option combination in group {group}")
    return {"unique_offers": len(after), "variant_groups": len(groups),
            "linked_variants": sum(map(len, groups.values())),
            "groups_with_options": sum(bool(rows[0][1]) for rows in groups.values())}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("baseline", help="Saved pre-change XML from this catalog snapshot")
    parser.add_argument("candidate", help="Saved staging XML from the same catalog snapshot")
    parser.add_argument("--variant-manifest", required=True,
                        help="JSON {feed offer ID: Woo variant ID}, read independently from the same Woo snapshot")
    parser.add_argument("--expected-origin", default="https://babykangaroo.shop",
                        help="Exact HTTPS landing origin expected in candidate data")
    args = parser.parse_args()
    try:
        print(json.dumps(compare(read(args.baseline), read(args.candidate),
                                 manifest(args.variant_manifest), args.expected_origin), sort_keys=True))
    except (ValueError, OSError, ElementTree.ParseError) as error:
        parser.exit(1, f"Feed comparison failed: {error}\n")


if __name__ == "__main__":
    main()
