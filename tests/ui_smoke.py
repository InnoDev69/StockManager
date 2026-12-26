#!/usr/bin/env python3
"""Playwright sync UI smoke test and screenshot capture for Stockly."""

from __future__ import annotations

import argparse
import os
import re
import sys
from pathlib import Path
from urllib.parse import urlparse

ROUTES = [
    "/",
    "/product_management",
    "/products/new",
    "/sales",
    "/sales/new",
    "/customers",
    "/products/barcodes",
    "/products/barcodes/print",
    "/metrics",
    "/notifications",
    "/settings",
    "/users",
]

VIEWPORTS = [
    ("1280x800", {"width": 1280, "height": 800}),
    ("800x550", {"width": 800, "height": 550}),
]


def compact(text: object) -> str:
    return re.sub(r"\s+", " ", str(text)).strip()


def slug_for(route: str) -> str:
    slug = re.sub(r"[^a-zA-Z0-9]+", "_", route.strip("/")).strip("_").lower()
    return slug or "home"


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Stockly Playwright UI smoke and snapshots")
    parser.add_argument("--base-url", default="http://127.0.0.1:5000")
    parser.add_argument("--tag", default="baseline")
    parser.add_argument("--user", default=os.environ.get("STOCKLY_TEST_USER"))
    parser.add_argument("--password", default=os.environ.get("STOCKLY_TEST_PASS"))
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    try:
        from playwright.sync_api import sync_playwright
    except ImportError as exc:
        print(f"Playwright is required: {exc}", file=sys.stderr)
        return 2

    base_url = args.base_url.rstrip("/")
    snapshot_root = Path(__file__).resolve().parent / "snapshots" / args.tag
    issues: list[str] = []
    state = {"label": "login"}
    screenshots = 0

    def add_issue(kind: str, detail: object) -> None:
        issues.append(f"[{state['label']}] {kind}: {compact(detail)}")

    def is_login_page(page) -> bool:
        return urlparse(page.url).path.rstrip("/").endswith("/login")

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True)
        context = browser.new_context(viewport=VIEWPORTS[0][1])
        page = context.new_page()
        page.set_default_timeout(15_000)

        def on_console(message) -> None:
            if message.type == "error":
                add_issue("console.error", message.text)

        def on_pageerror(error) -> None:
            add_issue("pageerror", error)

        def on_response(response) -> None:
            if response.status >= 500:
                url = response.url
                if url.startswith(base_url):
                    url = url[len(base_url):] or "/"
                add_issue("HTTP", f"{response.status} {url}")

        page.on("console", on_console)
        page.on("pageerror", on_pageerror)
        page.on("response", on_response)

        fatal = False
        try:
            page.goto(base_url + "/", wait_until="load")
        except Exception as exc:
            add_issue("navigation", f"/: {exc}")
            fatal = True

        if not fatal and is_login_page(page):
            if not args.user or not args.password:
                add_issue(
                    "login",
                    "redirected to /login but credentials were not provided "
                    "(--user/--password or STOCKLY_TEST_USER/STOCKLY_TEST_PASS)",
                )
                fatal = True
            else:
                try:
                    page.locator("#login-user").fill(args.user)
                    page.locator("#login-password").fill(args.password)
                    page.locator('form[action="/login"] button[type="submit"]').click()
                    for _ in range(60):
                        if not is_login_page(page):
                            break
                        page.wait_for_timeout(250)
                    else:
                        raise RuntimeError("still on /login after submit")
                    page.wait_for_load_state("load")
                except Exception as exc:
                    alert = ""
                    try:
                        alert = compact(page.locator(".alert-error").first.inner_text(timeout=1000))
                    except Exception:
                        pass
                    add_issue("login", f"login failed: {alert or exc}")
                    fatal = True

        if not fatal:
            for viewport_name, viewport in VIEWPORTS:
                page.set_viewport_size(viewport)
                out_dir = snapshot_root / viewport_name
                out_dir.mkdir(parents=True, exist_ok=True)
                for route in ROUTES:
                    state["label"] = f"{viewport_name} {route}"
                    out_file = out_dir / f"{slug_for(route)}.png"
                    try:
                        page.goto(base_url + route, wait_until="load")
                        page.wait_for_timeout(400)
                        page.screenshot(path=str(out_file), full_page=True)
                        screenshots += 1
                    except Exception as exc:
                        add_issue("route", f"{route}: {exc}")

        browser.close()

    print(
        f"UI smoke tag={args.tag} base={base_url} screenshots={screenshots} "
        f"issues={len(issues)} dir={snapshot_root}"
    )
    for issue in issues[:25]:
        print(f"  - {issue}")
    if len(issues) > 25:
        print(f"  ... and {len(issues) - 25} more")
    return 1 if issues else 0


if __name__ == "__main__":
    raise SystemExit(main())
