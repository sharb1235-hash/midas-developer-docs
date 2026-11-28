"""Read the BlockVellum staging catalog or inspect its archived evidence examples."""

import argparse
import json
import socket
import sys
from urllib.error import HTTPError, URLError
from urllib.request import HTTPRedirectHandler, Request, build_opener

ORIGIN = "https://midas-api-staging.up.railway.app"
MAX_BYTES = 2 * 1024 * 1024


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, message, headers, new_url):
        return None


def read_json(path):
    request = Request(ORIGIN + path, headers={"Accept": "application/json"})
    with build_opener(NoRedirect()).open(request, timeout=10) as response:
        if response.headers.get_content_type() != "application/json":
            raise ValueError("Expected JSON from BlockVellum")
        raw = response.read(MAX_BYTES + 1)
        if len(raw) > MAX_BYTES:
            raise ValueError("Response exceeded 2 MiB")
        return json.loads(raw)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("selection", choices=["catalog", "examples", "openapi"], nargs="?", default="catalog")
    args = parser.parse_args()
    try:
        paths = {"catalog": "/v1/catalog", "examples": "/v1/examples", "openapi": "/openapi.json"}
        payload = read_json(paths[args.selection])
        if args.selection == "catalog":
            fields = ("id", "path", "method", "network", "priceAtomic", "availability")
            payload = [{field: item[field] for field in fields} for item in payload["services"]]
        print(json.dumps(payload, indent=2))
    except HTTPError as error:
        print(f"BlockVellum returned HTTP {error.code}", file=sys.stderr)
        return 1
    except (KeyError, TypeError, ValueError, URLError, socket.timeout, OSError):
        print("BlockVellum response unavailable or invalid", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
