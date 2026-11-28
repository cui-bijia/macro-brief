from __future__ import annotations

import json
from pathlib import Path

from pipeline.analyze import classify_topics, detect_stance, extract_metrics, run_analyze
from pipeline.import_drop import load_inbox_items, load_special_reports, parse_frontmatter
from pipeline.ingest import (
    deduplicate_items,
    parse_cctv_jsonp_bytes,
    parse_morgan_stanley_html,
    parse_rss_bytes,
)
from pipeline.models import SourceItem, canonicalize_url, validate_site_bundle

SAMPLE_GS_RSS = b"""<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
  <item>
    <title>Global Markets Outlook: Fed Rates and Growth - Goldman Sachs</title>
    <link>https://www.goldmansachs.com/insights/global-markets-outlook?utm_source=test</link>
    <pubDate>Wed, 25 Nov 2026 19:01:00 GMT</pubDate>
    <description>Goldman Sachs expects global GDP growth of 2.8% and cautious Fed rate cuts in 2027.</description>
  </item>
  <item>
    <title>AI Data Center Power Demand Jumps 35% - Goldman Sachs</title>
    <link>https://www.goldmansachs.com/insights/ai-power-demand</link>
    <pubDate>Tue, 24 Nov 2026 08:00:00 GMT</pubDate>
    <description>Hyperscaler AI investment drives electricity grid demand.</description>
  </item>
</channel></rss>"""

SAMPLE_CCTV_JSONP = (
    'economy_zixun({"data":{"list":['
    '{"title":"2026年1-10月全国规模以上工业企业利润增长16.0%","url":"https://jingji.cctv.com/2026/11/27/art1.shtml","brief":"国家统计局发布最新工业经济数据，制造业与人工智能产业链利润回升明显。","focus_date":"2026-11-27 10:00:00"},'
    '{"title":"央行发布最新货币政策报告：保持利率与流动性合理充裕","url":"https://jingji.cctv.com/2026/11/26/art2.shtml","brief":"中国人民银行强调稳增长与防风险并重，支持实体经济融资成本稳中有降。","focus_date":"2026-11-26 18:30:00"}'
    "]}});"
).encode("utf-8")

SAMPLE_MS_HTML = b"""<html><body>
  <a href="/ideas/global-macro-outlook-2027"><h3>Global Macro Outlook 2027: Navigating Divergence</h3></a>
  <a href="/ideas/all">Read more</a>
</body></html>"""


def test_canonicalize_url_strips_tracking() -> None:
    url = "https://www.GoldmanSachs.com/insights/test/?utm_source=x&ref=abc&id=42"
    assert canonicalize_url(url) == "https://www.goldmansachs.com/insights/test?id=42"


def test_parse_rss_and_strip_suffix() -> None:
    cfg = {
        "id": "goldman_sachs",
        "name": "高盛 Goldman Sachs",
        "short_name": "高盛",
        "camp": "wall_street",
        "max_items": 10,
    }
    items = parse_rss_bytes(SAMPLE_GS_RSS, cfg)
    assert len(items) == 2
    assert items[0].title == "Global Markets Outlook: Fed Rates and Growth"
    assert "utm_source" not in items[0].url
    assert items[0].published_at == "2026-11-25T19:01:00Z"


def test_parse_cctv_jsonp() -> None:
    cfg = {
        "id": "cctv_economy_jsonp",
        "name": "央视网经济频道",
        "short_name": "央视经济",
        "camp": "china_official",
        "max_items": 10,
    }
    items = parse_cctv_jsonp_bytes(SAMPLE_CCTV_JSONP, cfg)
    assert len(items) == 2
    assert "16.0%" in items[0].title
    assert items[1].camp == "china_official"


def test_parse_morgan_stanley_html() -> None:
    cfg = {
        "id": "morgan_stanley",
        "name": "摩根士丹利 Morgan Stanley",
        "short_name": "摩根士丹利",
        "camp": "wall_street",
        "homepage": "https://www.morganstanley.com/ideas",
        "max_items": 5,
    }
    items = parse_morgan_stanley_html(SAMPLE_MS_HTML, cfg)
    assert len(items) == 1
    assert items[0].url == "https://www.morganstanley.com/ideas/global-macro-outlook-2027"


def test_deduplicate_items_removes_url_and_title_duplicates() -> None:
    a = SourceItem(
        id="1", camp="wall_street", source_id="gs", source_name="高盛", short_name="高盛",
        title="Global Outlook 2027", title_zh="", url="https://example.com/a", published_at="2026-11-25T00:00:00Z",
    )
    b = SourceItem(
        id="2", camp="wall_street", source_id="gs", source_name="高盛", short_name="高盛",
        title="Global Outlook 2027 - Goldman Sachs", title_zh="", url="https://example.com/b", published_at="2026-11-24T00:00:00Z",
    )
    deduped = deduplicate_items([a, b])
    assert len(deduped) == 1
    assert deduped[0].id == "1"


def test_topic_stance_and_metric_extraction() -> None:
    topics = classify_topics("Fed Rate Cut Outlook and AI Power Demand 35%", "GDP growth 2.8%")
    assert "利率与央行" in topics
    assert "AI与科技" in topics
    # Word-boundary check: "strategy" / "corporate" must not match "rate", "powerful" must not match "power"
    false_pos = classify_topics("Corporate strategy update with powerful leadership", "General note")
    assert "利率与央行" not in false_pos
    assert "能源与大宗" not in false_pos
    assert detect_stance("央行发布最新货币政策", "政策落实", "china_official") == "policy"
    metrics = extract_metrics("利润增长16.0%，规模达5000亿元，GDP 2.8%")
    assert "16.0%" in metrics
    assert "5000亿元" in metrics


def test_inbox_and_specials_import_and_full_analyze(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)

    inbox = tmp_path / "inbox"
    inbox.mkdir()
    (inbox / "gs_note.md").write_text(
        "---\ntitle: 高盛2027中国资产专题笔记\nsource_name: 个人整理·高盛研报\ncamp: personal_import\ntopics: [宏观与增长, 股市与资产配置]\n---\n# 高盛2027中国资产专题笔记\n\n核心结论：关注盈利修复与2027年政策弹性。",
        encoding="utf-8",
    )
    inbox_items = load_inbox_items(inbox)
    assert len(inbox_items) == 1
    assert inbox_items[0].title == "高盛2027中国资产专题笔记"

    specials = tmp_path / "specials"
    specials.mkdir()
    (specials / "2026-11-28-dual.md").write_text(
        "---\ntitle: 利率与AI双视角专刊\nsubtitle: 首期示例\npublished_at: 2026-11-28T08:00:00Z\ntopics: [利率与央行, AI与科技]\n---\n# 利率与AI双视角专刊\n\n这是来自 Antigravity 的深度对比分析。",
        encoding="utf-8",
    )
    loaded_specials = load_special_reports(specials)
    assert len(loaded_specials) == 1

    # Seed items.json with parsed GS + CCTV + inbox
    gs_items = parse_rss_bytes(SAMPLE_GS_RSS, {"id": "gs", "name": "高盛", "short_name": "高盛", "camp": "wall_street", "max_items": 10})
    cn_items = parse_cctv_jsonp_bytes(SAMPLE_CCTV_JSONP, {"id": "cctv", "name": "央视经济", "short_name": "央视经济", "camp": "china_official", "max_items": 10})
    items_path = tmp_path / "items.json"
    items_path.write_text(json.dumps([x.to_dict() for x in (gs_items + cn_items + inbox_items)], ensure_ascii=False), encoding="utf-8")

    health_path = tmp_path / "source_health.json"
    health_path.write_text("[]", encoding="utf-8")

    bundle = run_analyze(
        items_path=items_path,
        health_path=health_path,
        briefs_path=tmp_path / "briefs.json",
        specials_dir=specials,
        bundle_path=tmp_path / "site-bundle.json",
    )
    assert validate_site_bundle(bundle) == []
    assert bundle["analysis_mode"] == "rule-engine"
    assert bundle["stats"]["dual_brief_count"] >= 2
    assert bundle["stats"]["special_count"] == 1
    assert bundle["stats"]["personal_import_count"] == 1


def test_parse_frontmatter_handles_missing() -> None:
    meta, body = parse_frontmatter("# Plain Heading\n\nBody text.")
    assert meta == {}
    assert body.startswith("# Plain Heading")
