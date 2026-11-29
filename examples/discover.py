"""Read the BlockVellum catalog or inspect its archived evidence examples."""

import argparse
import json
import os
import re
import socket
import sys
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

MAX_BYTES = 2 * 1024 * 1024


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, message, headers, new_url):
        return None


def configured_origin():
    current, legacy = os.getenv("BLOCKVELLUM_ORIGIN"), os.getenv("MIDAS_ORIGIN")
    if current is not None and legacy is not None and current != legacy:
        raise ValueError("Set one value for BLOCKVELLUM_ORIGIN and its MIDAS alias")
    value = current if current is not None else legacy
    if not value or not re.fullmatch(r"https://[a-z0-9.-]+/?", value, re.IGNORECASE | re.ASCII):
        raise ValueError("Set BLOCKVELLUM_ORIGIN to the authorized HTTPS origin without a path or port")
    hostname = urlsplit(value).hostname or ""
    labels = hostname.split(".")
    if (len(labels) < 2 or not re.match(r"[a-z]", labels[-1])
            or any(not re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?", label) for label in labels)):
        raise ValueError("Set BLOCKVELLUM_ORIGIN to the authorized HTTPS hostname")
    return "https://" + hostname


def read_json(origin, path):
    request = Request(origin + path, headers={"Accept": "application/json"})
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
        payload = read_json(configured_origin(), paths[args.selection])
        if args.selection == "catalog":
            fields = ("id", "path", "method", "network", "priceAtomic", "availability")
            payload = [{field: item[field] for field in fields} for item in payload["services"]]
        print(json.dumps(payload, indent=2))
    except HTTPError as error:
        print(f"BlockVellum returned HTTP {error.code}", file=sys.stderr)
        return 1
    except (KeyError, TypeError, ValueError, URLError, socket.timeout, OSError):
        print("BlockVellum response unavailable or invalid. Check BLOCKVELLUM_ORIGIN.", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
