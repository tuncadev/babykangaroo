"""Synthetic public catalog for a human-reviewed local preview; no provider connections or writes."""
import argparse
import json
import struct
import zlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit

PORT = 18927
ORIGIN = f"http://127.0.0.1:{PORT}"
BASE = "/wp-content/uploads/fixture/"
STAMP = "2026-12-09T00:00:00Z"
MODES = ("normal", "missing-options", "missing-1651", "unavailable-1651",
         "backorder-to-instock-1651", "legacy-options")
IMAGES = {"base.png": (140, 140, 140), "1649.png": (39, 116, 168), "1651.png": (181, 100, 44)}
ROWS = ((1649, "VD-space-0507-5312", 13028, "base", "Без механізму"),
        (1651, "VD-space-0507-5314", 14137, "lift", "З механізмом"))
ATTRIBUTES = [{"key": "mechanism", "name": "mechanism", "label": "Механізм",
               "options": [{"value": key, "label": label} for _, _, _, key, label in ROWS]}]


def image(name):
    return ORIGIN + BASE + name


def product(product_id, slug, name, price, maximum, variable):
    return {"id": product_id, "slug": slug, "name": name, "image": image("base.png"),
            "imageAlt": "Synthetic fixture image", "gallery": [], "price": price,
            "priceMax": maximum, "variable": variable, "draft": False, "sku": f"FIXTURE-{product_id}",
            "stockStatus": "instock", "modified": STAMP, "category": "fixture",
            "categoryIds": [], "categorySlugs": [], "categoryLabel": "Fixture",
            "description": "Synthetic staging catalog", "excerpt": "Synthetic staging catalog",
            "descriptionHtml": "", "attributes": []}


PRODUCTS = [
    product(1643, "space-0507", "SPACE-0507 · staging fixture", 13028, 14137, True),
    product(2000, "unrelated-fixture", "Independent control", 1000, 1000, False),
]
VARIANTS = [{"id": i, "productId": 1643, "sku": sku, "price": price, "stockStatus": "instock",
             "image": image(f"{i}.png"), "gallery": [], "attributes": [{"name": "Механізм", "value": label}]}
            for i, sku, price, _, label in ROWS]


def catalog_variants(mode):
    if mode != "backorder-to-instock-1651":
        return VARIANTS
    return [{**variant, "stockStatus": "onbackorder"} if variant["id"] == 1651 else variant
            for variant in VARIANTS]


def options(mode):
    choices = []
    for i, _, price, value, _ in ROWS:
        if i == 1651 and mode == "missing-1651":
            continue
        out_of_stock = i == 1651 and mode == "unavailable-1651"
        choice = {"id": i, "attributes": {"mechanism": value}, "price": price,
                  "purchasable": not out_of_stock, "minQuantity": 1, "maxQuantity": 5,
                  "image": image(f"{i}.png"), "gallery": []}
        if mode != "legacy-options":
            choice["stockStatus"] = "outofstock" if out_of_stock else "instock"
        choices.append(choice)
    return {"id": 1643, "attributes": ATTRIBUTES, "variations": choices, "currency": "UAH"}


def png(rgb):
    def chunk(kind, payload):
        return struct.pack(">I", len(payload)) + kind + payload + struct.pack(">I", zlib.crc32(kind + payload))
    dimensions = struct.pack(">IIBBBBB", 64, 64, 8, 2, 0, 0, 0)
    pixels = (b"\x00" + bytes(rgb) * 64) * 64
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", dimensions) + chunk(b"IDAT", zlib.compress(pixels)) + chunk(b"IEND", b"")


class Fixture(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def send_bytes(self, status, data, content_type):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def json(self, status, data):
        self.send_bytes(status, json.dumps(data, ensure_ascii=False).encode(), "application/json")

    def do_POST(self):
        if urlsplit(self.path).path != "/graphql" or self.headers.get("Authorization"):
            return self.json(405, {"error": "Unsupported fixture request"})
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 16384:
                raise ValueError
            body = json.loads(self.rfile.read(size))
            query, variables = body["query"], body["variables"]
            if not isinstance(query, str) or not isinstance(variables, dict):
                raise ValueError
        except (ValueError, TypeError, KeyError):
            return self.json(400, {"error": "Invalid fixture request"})
        if query.startswith("query BabyKangarooHomepage(") and variables == {"preview": False}:
            return self.json(200, {"data": {"babyKangarooHomepage": {
                "copy": "{}", "selections": "{}", "categories": [], "products": PRODUCTS}}})
        if query.startswith("query BabyKangarooVariants(") and set(variables) == {"productId"}:
            requested = variables["productId"]
            variants = catalog_variants(self.server.fixture_mode) if requested is None or requested == 1643 else []
            return self.json(200, {"data": {"babyKangarooVariants": variants}})
        return self.json(400, {"error": "Unsupported catalog operation"})

    def do_GET(self):
        if self.headers.get("Authorization"):
            return self.json(403, {"error": "Credentials are not accepted by this fixture"})
        url = urlsplit(self.path)
        if url.path.startswith(BASE) and url.path[len(BASE):] in IMAGES:
            return self.send_bytes(200, png(IMAGES[url.path[len(BASE):]]), "image/png")
        route = parse_qs(url.query).get("rest_route")
        if url.path == "/index.php" and route == ["/babykangaroo/v1/products/1643/options"]:
            if self.server.fixture_mode == "missing-options":
                return self.json(503, {"message": "Synthetic options failure"})
            return self.json(200, options(self.server.fixture_mode))
        return self.json(404, {"error": "Unsupported fixture route"})


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--mode", choices=MODES, default="normal")
    parser.add_argument("--serve-for-authorized-local-review", action="store_true", required=True)
    args = parser.parse_args()
    with ThreadingHTTPServer(("127.0.0.1", PORT), Fixture) as fixture:
        fixture.fixture_mode = args.mode
        fixture.serve_forever()
