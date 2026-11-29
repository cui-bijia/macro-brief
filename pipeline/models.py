from __future__ import annotations

from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
import hashlib
import re
from typing import Literal
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

Camp = Literal["wall_street", "china_official", "mining_global", "mining_china", "personal_import"]
Stance = Literal["bullish", "cautious", "neutral", "policy"]

TRACKING_PARAMS = {
    "utm_source",
    "utm_medium",
    "utm_campaign",
    "utm_term",
    "utm_content",
    "oc",
    "ref",
    "fbclid",
    "gclid",
}


def canonicalize_url(raw_url: str) -> str:
    """Normalize a URL by stripping common tracking parameters and trailing slashes."""
    url = raw_url.strip()
    if not url:
        return ""
    parts = urlsplit(url)
    kept_query = [
        (k, v)
        for k, v in parse_qsl(parts.query, keep_blank_values=False)
        if k.lower() not in TRACKING_PARAMS
    ]
    cleaned_path = parts.path.rstrip("/") or "/"
    return urlunsplit((
        parts.scheme.lower() or "https",
        parts.netloc.lower(),
        cleaned_path,
        urlencode(kept_query, doseq=True),
        "",
    ))


def make_item_id(url: str, fallback_title: str = "") -> str:
    seed = canonicalize_url(url) or fallback_title.strip().lower()
    return hashlib.sha256(seed.encode("utf-8")).hexdigest()[:16]


def normalize_title_key(title: str) -> str:
    """Build a normalized title key for fuzzy cross-feed deduplication."""
    cleaned = re.sub(r"\s*[-|–—]\s*(Goldman Sachs|J\.?P\.?\s*Morgan|Morgan Stanley|BlackRock|Bridgewater|央视网|经济频道|国家统计局|中国人民银行).*$", "", title, flags=re.I)
    cleaned = re.sub(r"[^\w\u4e00-\u9fff]+", "", cleaned).lower()
    return cleaned[:80]


def now_utc_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


@dataclass(frozen=True)
class SourceItem:
    id: str
    camp: Camp
    source_id: str
    source_name: str
    short_name: str
    title: str
    title_zh: str
    url: str
    published_at: str
    raw_snippet: str = ""
    topics: list[str] = field(default_factory=list)
    summary_zh: str = ""
    key_points: list[str] = field(default_factory=list)
    metrics_cited: list[str] = field(default_factory=list)
    stance: Stance = "neutral"
    is_ai_summarized: bool = False

    def to_dict(self) -> dict:
        return asdict(self)


@dataclass(frozen=True)
class DualPerspectiveBrief:
    id: str
    topic: str
    headline: str
    updated_at: str
    wall_street_angle: str
    china_official_angle: str
    divergence_note: str
    watch_points: list[str]
    wall_street_item_ids: list[str]
    china_official_item_ids: list[str]
    is_ai_generated: bool = False

    def to_dict(self) -> dict:
        return asdict(self)


@dataclass(frozen=True)
class SpecialReport:
    id: str
    title: str
    subtitle: str
    published_at: str
    source_label: str
    topics: list[str]
    summary_zh: str
    body_md: str
    origin_url: str = ""

    def to_dict(self) -> dict:
        return asdict(self)


@dataclass(frozen=True)
class SourceRunStatus:
    source_id: str
    source_name: str
    camp: Camp
    status: Literal["ok", "error", "skipped"]
    fetched_count: int
    error_message: str = ""

    def to_dict(self) -> dict:
        return asdict(self)


def validate_site_bundle(bundle: dict) -> list[str]:
    """Validate the top-level site-bundle.json contract and return a list of errors."""
    errors: list[str] = []
    for key in ("generated_at", "analysis_mode", "stats", "source_health", "dual_briefs", "items", "specials"):
        if key not in bundle:
            errors.append(f"Missing required top-level key: {key}")
    if not isinstance(bundle.get("items", None), list):
        errors.append("`items` must be a list")
    else:
        for idx, item in enumerate(bundle["items"]):
            for req_field in ("id", "camp", "source_name", "title", "url", "published_at"):
                if not item.get(req_field):
                    errors.append(f"items[{idx}] missing non-empty `{req_field}`")
    if not isinstance(bundle.get("dual_briefs", None), list):
        errors.append("`dual_briefs` must be a list")
    return errors
