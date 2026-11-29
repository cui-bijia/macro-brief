from __future__ import annotations

import concurrent.futures
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
import html
import json
from pathlib import Path
import re
import threading
import time
from typing import Any
import urllib.error
from urllib.parse import parse_qs, urljoin, urlsplit
import urllib.request
import xml.etree.ElementTree as ET

from bs4 import BeautifulSoup

from pipeline.models import (
    SourceItem,
    SourceRunStatus,
    canonicalize_url,
    make_item_id,
    normalize_title_key,
    now_utc_iso,
)

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "data"
SOURCES_PATH = DATA_DIR / "sources.json"
ITEMS_PATH = DATA_DIR / "items.json"
HEALTH_PATH = DATA_DIR / "source_health.json"

DEFAULT_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36"
    ),
    "Accept-Language": "zh-CN,zh;q=0.9,en-US;q=0.8,en;q=0.7",
}

RETRYABLE_HTTP_CODES = {429, 500, 502, 503, 504}
HOST_MIN_INTERVALS: dict[str, float] = {
    "news.google.com": 1.6,
    "www.bing.com": 0.6,
}
DEFAULT_HOST_INTERVAL = 0.25


class _HostPacer:
    """Serialize and pace outbound requests per host to prevent burst HTTP 429s."""

    def __init__(self, host_intervals: dict[str, float] | None = None, default_interval: float = DEFAULT_HOST_INTERVAL) -> None:
        self._host_intervals = host_intervals if host_intervals is not None else dict(HOST_MIN_INTERVALS)
        self._default_interval = default_interval
        self._guard = threading.Lock()
        self._locks: dict[str, threading.Lock] = {}
        self._last_at: dict[str, float] = {}

    def wait(self, host: str) -> None:
        key = host.lower()
        interval = self._host_intervals.get(key, self._default_interval)
        if interval <= 0:
            return
        with self._guard:
            host_lock = self._locks.setdefault(key, threading.Lock())
        with host_lock:
            now = time.monotonic()
            prev = self._last_at.get(key)
            if prev is not None:
                remaining = interval - (now - prev)
                if remaining > 0:
                    time.sleep(remaining)
            self._last_at[key] = time.monotonic()


_HOST_PACER = _HostPacer()


def unwrap_redirect_url(raw_link: str) -> str:
    """Unwrap Bing News RSS apiclick.aspx redirect URLs to their clean destination URL."""
    link = raw_link.strip()
    if not link:
        return ""
    parts = urlsplit(link)
    if parts.netloc.lower().endswith("bing.com") and "apiclick.aspx" in parts.path.lower():
        target = parse_qs(parts.query).get("url", [""])[0].strip()
        if target.startswith(("http://", "https://")):
            return target
    return link


def strip_html(raw: str) -> str:
    if not raw:
        return ""
    text = BeautifulSoup(raw, "html.parser").get_text(" ", strip=True)
    text = html.unescape(text)
    return re.sub(r"\s+", " ", text).strip()


def clean_source_suffix(title: str) -> str:
    cleaned = html.unescape(title).strip()
    cleaned = re.sub(
        r"\s*[-|–—]\s*(Goldman Sachs|J\.?P\.?\s*Morgan|Morgan Stanley|BlackRock|Bridgewater|McKinsey\s*&\s*Company|Deloitte|PwC|International Energy Agency|IEA|央视网|经济频道|国家统计局|中国人民银行|中国政府网|新华网[^\s-]*|人民网)\s*$",
        "",
        cleaned,
        flags=re.I,
    )
    return cleaned.strip()


def parse_timestamp(raw: str | None) -> str:
    if not raw or not raw.strip():
        return now_utc_iso()
    value = raw.strip()
    try:
        dt = parsedate_to_datetime(value)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")
    except Exception:
        pass
    for fmt in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%d %H:%M", "%Y-%m-%d", "%Y/%m/%d %H:%M:%S"):
        try:
            dt = datetime.strptime(value, fmt).replace(tzinfo=timezone.utc)
            return dt.isoformat().replace("+00:00", "Z")
        except ValueError:
            continue
    return now_utc_iso()


def fetch_bytes(
    url: str,
    timeout: int = 18,
    max_retries: int = 3,
    backoff_base: float = 2.0,
    pacer: _HostPacer | None = _HOST_PACER,
) -> bytes:
    host = urlsplit(url).netloc.lower()
    last_exc: Exception | None = None
    for attempt in range(max_retries):
        if pacer is not None and host:
            pacer.wait(host)
        req = urllib.request.Request(url, headers=DEFAULT_HEADERS)
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return resp.read()
        except urllib.error.HTTPError as exc:
            last_exc = exc
            if exc.code in RETRYABLE_HTTP_CODES and attempt < max_retries - 1:
                retry_after_raw = exc.headers.get("Retry-After") if exc.headers else None
                delay = backoff_base * (2 ** attempt)
                if retry_after_raw and retry_after_raw.strip().isdigit():
                    delay = min(12.0, max(delay, float(retry_after_raw.strip())))
                time.sleep(delay)
                continue
            raise
        except (urllib.error.URLError, TimeoutError) as exc:
            last_exc = exc
            if attempt < max_retries - 1:
                time.sleep(backoff_base * (2 ** attempt))
                continue
            raise
    assert last_exc is not None
    raise last_exc


def parse_rss_bytes(raw_xml: bytes, source_cfg: dict[str, Any]) -> list[SourceItem]:
    root = ET.fromstring(raw_xml)
    max_items = int(source_cfg.get("max_items", 15))
    items: list[SourceItem] = []

    for node in root.findall(".//item"):
        raw_title = (node.findtext("title") or "").strip()
        raw_link = (node.findtext("link") or "").strip()
        if not raw_title or not raw_link:
            continue
        title = clean_source_suffix(raw_title)
        if not title or title.lower() in {
            "videos",
            "insights",
            "research",
            "what we do",
            "blackrock investment institute videos",
        }:
            continue
        desc = strip_html(node.findtext("description") or "")
        # Remove repetitive title echo inside Google News descriptions
        if desc.lower().startswith(title.lower()):
            desc = desc[len(title):].strip(" -–—|")
        pub_at = parse_timestamp(node.findtext("pubDate"))
        url = canonicalize_url(unwrap_redirect_url(raw_link))
        items.append(
            SourceItem(
                id=make_item_id(url, title),
                camp=source_cfg["camp"],
                source_id=source_cfg["id"],
                source_name=source_cfg["name"],
                short_name=source_cfg["short_name"],
                title=title,
                title_zh=title if source_cfg["camp"] in {"china_official", "mining_china"} else "",
                url=url,
                published_at=pub_at,
                raw_snippet=desc[:500],
                topics=list(source_cfg.get("default_topics", [])),
            )
        )
        if len(items) >= max_items:
            break
    return items


def parse_cctv_jsonp_bytes(raw_bytes: bytes, source_cfg: dict[str, Any]) -> list[SourceItem]:
    text = raw_bytes.decode("utf-8", errors="ignore").strip()
    match = re.search(r"\((\{.*\})\)\s*;?\s*$", text, re.S)
    if not match:
        raise ValueError("Unable to extract JSON object from CCTV JSONP payload")
    payload = json.loads(match.group(1))
    entries = payload.get("data", {}).get("list", [])
    max_items = int(source_cfg.get("max_items", 20))
    items: list[SourceItem] = []

    for entry in entries:
        title = html.unescape((entry.get("title") or "").strip())
        link = (entry.get("url") or "").strip()
        if not title or not link:
            continue
        brief = strip_html(entry.get("brief") or "")
        pub_at = parse_timestamp(entry.get("focus_date"))
        url = canonicalize_url(link)
        items.append(
            SourceItem(
                id=make_item_id(url, title),
                camp=source_cfg["camp"],
                source_id=source_cfg["id"],
                source_name=source_cfg["name"],
                short_name=source_cfg["short_name"],
                title=title,
                title_zh=title,
                url=url,
                published_at=pub_at,
                raw_snippet=brief[:500],
            )
        )
        if len(items) >= max_items:
            break
    return items


def parse_morgan_stanley_html(raw_bytes: bytes, source_cfg: dict[str, Any]) -> list[SourceItem]:
    soup = BeautifulSoup(raw_bytes.decode("utf-8", errors="ignore"), "html.parser")
    base_url = source_cfg.get("homepage", "https://www.morganstanley.com/ideas")
    max_items = int(source_cfg.get("max_items", 12))
    seen_urls: set[str] = set()
    items: list[SourceItem] = []

    for anchor in soup.find_all("a", href=True):
        href = anchor["href"].strip()
        if not re.search(r"/ideas/[a-z0-9-]+", href, re.I):
            continue
        if any(skip in href.lower() for skip in ("/ideas/all", "/ideas/topics", "/ideas/podcasts#", "#")):
            continue
        full_url = canonicalize_url(urljoin(base_url, href))
        if full_url in seen_urls:
            continue
        heading = anchor.find(["h1", "h2", "h3", "h4", "span", "p"])
        raw_title = (heading.get_text(" ", strip=True) if heading else anchor.get_text(" ", strip=True)).strip()
        raw_title = re.sub(r"\s+", " ", raw_title)
        if len(raw_title) < 16 or len(raw_title) > 180:
            continue
        if raw_title.lower() in {"read more", "learn more", "listen now", "view all ideas"}:
            continue
        seen_urls.add(full_url)
        items.append(
            SourceItem(
                id=make_item_id(full_url, raw_title),
                camp=source_cfg["camp"],
                source_id=source_cfg["id"],
                source_name=source_cfg["name"],
                short_name=source_cfg["short_name"],
                title=raw_title,
                title_zh="",
                url=full_url,
                published_at=now_utc_iso(),
                raw_snippet="Morgan Stanley Ideas 公开研究文章（点击原文查看完整报告）。",
            )
        )
        if len(items) >= max_items:
            break
    return items


def _fallback_rss_urls(source_cfg: dict[str, Any]) -> list[str]:
    raw = source_cfg.get("fallback_rss")
    if isinstance(raw, str) and raw.strip():
        return [raw.strip()]
    if isinstance(raw, list):
        return [u.strip() for u in raw if isinstance(u, str) and u.strip()]
    return []


def fetch_single_source(source_cfg: dict[str, Any]) -> tuple[list[SourceItem], SourceRunStatus]:
    if not source_cfg.get("enabled", True):
        return [], SourceRunStatus(
            source_id=source_cfg["id"],
            source_name=source_cfg["name"],
            camp=source_cfg["camp"],
            status="skipped",
            fetched_count=0,
        )
    kind = source_cfg["kind"]
    min_items = int(source_cfg.get("min_items", 1))
    primary_items: list[SourceItem] = []
    primary_error = ""

    try:
        raw = fetch_bytes(source_cfg["url"])
        if kind == "rss":
            primary_items = parse_rss_bytes(raw, source_cfg)
        elif kind == "cctv_jsonp":
            primary_items = parse_cctv_jsonp_bytes(raw, source_cfg)
        elif kind == "ms_html":
            primary_items = parse_morgan_stanley_html(raw, source_cfg)
        else:
            raise ValueError(f"Unsupported source kind: {kind}")

        if len(primary_items) >= min_items:
            return primary_items, SourceRunStatus(
                source_id=source_cfg["id"],
                source_name=source_cfg["name"],
                camp=source_cfg["camp"],
                status="ok",
                fetched_count=len(primary_items),
            )
    except Exception as exc:
        primary_error = str(exc)[:200]

    fallback_error = ""
    for fb_url in _fallback_rss_urls(source_cfg):
        try:
            fb_raw = fetch_bytes(fb_url)
            fb_items = parse_rss_bytes(fb_raw, source_cfg)
            if fb_items:
                return fb_items, SourceRunStatus(
                    source_id=source_cfg["id"],
                    source_name=source_cfg["name"],
                    camp=source_cfg["camp"],
                    status="ok",
                    fetched_count=len(fb_items),
                )
        except Exception as fb_exc:
            fallback_error = str(fb_exc)[:200]

    if primary_items:
        return primary_items, SourceRunStatus(
            source_id=source_cfg["id"],
            source_name=source_cfg["name"],
            camp=source_cfg["camp"],
            status="ok",
            fetched_count=len(primary_items),
        )

    err_msg = primary_error or fallback_error or "No items fetched from primary or fallback feeds"
    return [], SourceRunStatus(
        source_id=source_cfg["id"],
        source_name=source_cfg["name"],
        camp=source_cfg["camp"],
        status="error",
        fetched_count=0,
        error_message=err_msg[:200],
    )


def deduplicate_items(items: list[SourceItem]) -> list[SourceItem]:
    """Deduplicate by canonical URL and normalized title, preferring newer & richer snippets."""
    by_id: dict[str, SourceItem] = {}
    seen_title_keys: dict[str, str] = {}

    sorted_items = sorted(items, key=lambda x: (x.published_at, len(x.raw_snippet)), reverse=True)
    for item in sorted_items:
        tkey = f"{item.camp}:{normalize_title_key(item.title)}"
        if item.id in by_id:
            continue
        if normalize_title_key(item.title) and tkey in seen_title_keys:
            continue
        by_id[item.id] = item
        if normalize_title_key(item.title):
            seen_title_keys[tkey] = item.id
    return sorted(by_id.values(), key=lambda x: x.published_at, reverse=True)


def load_existing_personal_imports(items_path: Path = ITEMS_PATH) -> list[SourceItem]:
    if not items_path.exists():
        return []
    try:
        raw = json.loads(items_path.read_text(encoding="utf-8"))
    except Exception:
        return []
    kept: list[SourceItem] = []
    for entry in raw:
        if entry.get("camp") == "personal_import":
            kept.append(SourceItem(**entry))
    return kept


def run_ingest(
    sources_path: Path = SOURCES_PATH,
    items_path: Path = ITEMS_PATH,
    health_path: Path = HEALTH_PATH,
) -> tuple[list[SourceItem], list[SourceRunStatus]]:
    cfg = json.loads(sources_path.read_text(encoding="utf-8"))
    sources = cfg.get("sources", [])

    fetched_items: list[SourceItem] = []
    statuses: list[SourceRunStatus] = []

    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
        results = list(pool.map(fetch_single_source, sources))

    for items, status in results:
        fetched_items.extend(items)
        statuses.append(status)

    personal_items = load_existing_personal_imports(items_path)
    merged = deduplicate_items(personal_items + fetched_items)

    items_path.parent.mkdir(parents=True, exist_ok=True)
    items_path.write_text(
        json.dumps([i.to_dict() for i in merged], indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    health_path.write_text(
        json.dumps([s.to_dict() for s in statuses], indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    return merged, statuses


if __name__ == "__main__":
    items, statuses = run_ingest()
    ok_cnt = sum(1 for s in statuses if s.status == "ok")
    print(f"Ingest complete: {len(items)} deduplicated items from {ok_cnt}/{len(statuses)} active sources.")
    for st in statuses:
        suffix = f" ({st.error_message})" if st.error_message else ""
        print(f"  [{st.status:5s}] {st.source_name}: {st.fetched_count}{suffix}")
