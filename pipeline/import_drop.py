from __future__ import annotations

from datetime import datetime, timezone
import json
from pathlib import Path
import re
from typing import Any

from pypdf import PdfReader

from pipeline.ingest import ITEMS_PATH, deduplicate_items
from pipeline.models import SourceItem, SpecialReport, make_item_id, now_utc_iso

ROOT_DIR = Path(__file__).resolve().parent.parent
INBOX_DIR = ROOT_DIR / "content" / "inbox"
SPECIALS_DIR = ROOT_DIR / "content" / "specials"


def parse_frontmatter(text: str) -> tuple[dict[str, Any], str]:
    """Parse lightweight YAML-like frontmatter without requiring PyYAML."""
    if not text.startswith("---"):
        return {}, text.strip()
    match = re.match(r"^---\s*\r?\n(.*?)\r?\n---\s*\r?\n(.*)$", text, re.S)
    if not match:
        return {}, text.strip()
    raw_meta, body = match.group(1), match.group(2).strip()
    meta: dict[str, Any] = {}
    for line in raw_meta.splitlines():
        line = line.strip()
        if not line or line.startswith("#") or ":" not in line:
            continue
        key, val = line.split(":", 1)
        key = key.strip()
        val = val.strip().strip('"').strip("'")
        if val.startswith("[") and val.endswith("]"):
            inner = val[1:-1].strip()
            meta[key] = [x.strip().strip('"').strip("'") for x in inner.split(",") if x.strip()]
        else:
            meta[key] = val
    return meta, body


def extract_pdf_text(pdf_path: Path, max_pages: int = 12) -> str:
    reader = PdfReader(str(pdf_path))
    chunks: list[str] = []
    for page in reader.pages[:max_pages]:
        txt = (page.extract_text() or "").strip()
        if txt:
            chunks.append(txt)
    return re.sub(r"\s+", " ", " ".join(chunks)).strip()


def load_inbox_items(inbox_dir: Path = INBOX_DIR) -> list[SourceItem]:
    if not inbox_dir.exists():
        return []
    imported: list[SourceItem] = []

    for path in sorted(inbox_dir.iterdir()):
        if not path.is_file() or path.name.startswith(".") or path.name.lower() == "readme.md":
            continue
        ext = path.suffix.lower()
        if ext not in {".md", ".txt", ".pdf"}:
            continue

        mtime_iso = (
            datetime.fromtimestamp(path.stat().st_mtime, tz=timezone.utc)
            .replace(microsecond=0)
            .isoformat()
            .replace("+00:00", "Z")
        )

        if ext == ".pdf":
            body = extract_pdf_text(path)
            meta: dict[str, Any] = {}
            title = path.stem.replace("_", " ").replace("-", " ").strip()
            source_name = "个人导入 PDF 研报"
        else:
            raw_text = path.read_text(encoding="utf-8", errors="ignore")
            meta, body = parse_frontmatter(raw_text)
            heading_match = re.search(r"^#\s+(.+)$", body, re.M)
            title = str(meta.get("title") or (heading_match.group(1).strip() if heading_match else path.stem))
            source_name = str(meta.get("source_name") or "个人导入研报")

        camp_raw = str(meta.get("camp") or "personal_import")
        camp = camp_raw if camp_raw in {"wall_street", "china_official", "personal_import"} else "personal_import"
        origin_url = str(meta.get("url") or f"local://content/inbox/{path.name}")
        published_at = str(meta.get("published_at") or mtime_iso)
        topics = meta.get("topics") if isinstance(meta.get("topics"), list) else []

        clean_snippet = re.sub(r"[#>*`\[\]]+", " ", body)
        clean_snippet = re.sub(r"\s+", " ", clean_snippet).strip()[:700]

        imported.append(
            SourceItem(
                id=make_item_id(origin_url, title),
                camp=camp,  # type: ignore[arg-type]
                source_id="local_inbox",
                source_name=source_name,
                short_name=str(meta.get("short_name") or "个人导入"),
                title=title,
                title_zh=str(meta.get("title_zh") or title),
                url=origin_url,
                published_at=published_at,
                raw_snippet=clean_snippet,
                topics=topics,
            )
        )
    return imported


def load_special_reports(specials_dir: Path = SPECIALS_DIR) -> list[SpecialReport]:
    if not specials_dir.exists():
        return []
    reports: list[SpecialReport] = []

    for path in sorted(specials_dir.glob("*.md")):
        if path.name.lower() == "readme.md":
            continue
        raw_text = path.read_text(encoding="utf-8", errors="ignore")
        meta, body = parse_frontmatter(raw_text)
        heading_match = re.search(r"^#\s+(.+)$", body, re.M)
        title = str(meta.get("title") or (heading_match.group(1).strip() if heading_match else path.stem))
        subtitle = str(meta.get("subtitle") or "Antigravity / 个人深度双视角专刊")
        published_at = str(meta.get("published_at") or now_utc_iso())
        source_label = str(meta.get("source_label") or "深度专刊")
        origin_url = str(meta.get("url") or "")
        topics = meta.get("topics") if isinstance(meta.get("topics"), list) else ["双视角专刊"]

        summary_zh = str(meta.get("summary_zh") or "")
        if not summary_zh:
            paras = [p.strip() for p in body.split("\n\n") if p.strip() and not p.strip().startswith("#")]
            summary_zh = re.sub(r"\s+", " ", paras[0])[:220] if paras else title

        reports.append(
            SpecialReport(
                id=make_item_id(f"special://{path.name}", title),
                title=title,
                subtitle=subtitle,
                published_at=published_at,
                source_label=source_label,
                topics=topics,
                summary_zh=summary_zh,
                body_md=body,
                origin_url=origin_url,
            )
        )
    return sorted(reports, key=lambda r: r.published_at, reverse=True)


def run_import(inbox_dir: Path = INBOX_DIR, items_path: Path = ITEMS_PATH) -> list[SourceItem]:
    existing: list[SourceItem] = []
    if items_path.exists():
        for entry in json.loads(items_path.read_text(encoding="utf-8")):
            existing.append(SourceItem(**entry))
    new_items = load_inbox_items(inbox_dir)
    merged = deduplicate_items(new_items + existing)
    items_path.parent.mkdir(parents=True, exist_ok=True)
    items_path.write_text(
        json.dumps([i.to_dict() for i in merged], indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    return new_items


if __name__ == "__main__":
    added = run_import()
    specials = load_special_reports()
    print(f"Inbox import complete: {len(added)} inbox items merged; {len(specials)} special reports found.")
