from __future__ import annotations

import io
import json
from pathlib import Path
import urllib.error

from pipeline.analyze import classify_topics, detect_stance, extract_metrics, run_analyze
from pipeline.import_drop import load_inbox_items, load_special_reports, parse_frontmatter
from pipeline.ingest import (
    _HostPacer,
    deduplicate_items,
    fetch_bytes,
    fetch_single_source,
    parse_cctv_jsonp_bytes,
    parse_morgan_stanley_html,
    parse_rss_bytes,
    unwrap_redirect_url,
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


def test_unwrap_bing_redirect_url() -> None:
    bing_url = (
        "http://www.bing.com/news/apiclick.aspx?ref=FexRss&tid=abc"
        "&url=https%3a%2f%2fwww.jpmorgan.com%2finsights%2fglobal-research%2fmacro-outlook%3futm_source%3dbing"
    )
    unwrapped = unwrap_redirect_url(bing_url)
    assert unwrapped == "https://www.jpmorgan.com/insights/global-research/macro-outlook?utm_source=bing"
    assert canonicalize_url(unwrapped) == "https://www.jpmorgan.com/insights/global-research/macro-outlook"
    assert unwrap_redirect_url("https://www.goldmansachs.com/insights/a") == "https://www.goldmansachs.com/insights/a"


def test_fetch_bytes_retries_on_http_429(monkeypatch) -> None:
    calls = {"count": 0}
    sleeps: list[float] = []

    class _FakeResp:
        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def read(self) -> bytes:
            return b"<rss/>"

    def fake_urlopen(req, timeout=18):
        calls["count"] += 1
        if calls["count"] == 1:
            raise urllib.error.HTTPError(
                req.full_url, 429, "Too Many Requests", hdrs={"Retry-After": "3"}, fp=io.BytesIO(b"")
            )
        return _FakeResp()

    monkeypatch.setattr("urllib.request.urlopen", fake_urlopen)
    monkeypatch.setattr("pipeline.ingest.time.sleep", lambda s: sleeps.append(s))

    data = fetch_bytes("https://news.google.com/rss/search?q=test", pacer=None)
    assert data == b"<rss/>"
    assert calls["count"] == 2
    assert sleeps == [3.0]


def test_fetch_single_source_falls_back_on_primary_429(monkeypatch) -> None:
    sample_bing_rss = b"""<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
  <item>
    <title>Global Macro Outlook 2027 - J.P. Morgan</title>
    <link>http://www.bing.com/news/apiclick.aspx?ref=FexRss&amp;url=https%3a%2f%2fwww.jpmorgan.com%2finsights%2fmacro-2027</link>
    <pubDate>Sat, 28 Nov 2026 12:00:00 GMT</pubDate>
    <description>J.P. Morgan research expects steady 2.4% growth.</description>
  </item>
</channel></rss>"""

    def fake_fetch(url: str, **kwargs) -> bytes:
        if "news.google.com" in url:
            raise urllib.error.HTTPError(url, 429, "Too Many Requests", hdrs=None, fp=io.BytesIO(b""))
        return sample_bing_rss

    monkeypatch.setattr("pipeline.ingest.fetch_bytes", fake_fetch)

    cfg = {
        "id": "jp_morgan",
        "name": "摩根大通 J.P. Morgan",
        "short_name": "摩根大通",
        "camp": "wall_street",
        "kind": "rss",
        "url": "https://news.google.com/rss/search?q=site:jpmorgan.com/insights",
        "fallback_rss": "https://www.bing.com/news/search?q=site:jpmorgan.com/insights&format=rss",
        "max_items": 15,
        "enabled": True,
    }
    items, status = fetch_single_source(cfg)
    assert status.status == "ok"
    assert status.fetched_count == 1
    assert items[0].url == "https://www.jpmorgan.com/insights/macro-2027"
    assert items[0].title == "Global Macro Outlook 2027"


def test_host_pacer_enforces_spacing_per_host(monkeypatch) -> None:
    now = {"t": 100.0}
    slept: list[float] = []

    def fake_monotonic() -> float:
        return now["t"]

    def fake_sleep(sec: float) -> None:
        slept.append(round(sec, 2))
        now["t"] += sec

    monkeypatch.setattr("pipeline.ingest.time.monotonic", fake_monotonic)
    monkeypatch.setattr("pipeline.ingest.time.sleep", fake_sleep)

    pacer = _HostPacer({"news.google.com": 1.5}, default_interval=0.2)
    pacer.wait("news.google.com")
    pacer.wait("www.bing.com")
    now["t"] += 0.5
    pacer.wait("news.google.com")
    assert slept == [1.0]


def test_smart_mining_classification_and_dual_brief(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)

    assert "智能矿山" in classify_topics("Autonomous Mining Truck Fleet Cuts Cost 15%", "Open-pit haulage AI")
    assert "智能矿山" in classify_topics("国家矿山安全监察局推进非煤矿山智能化建设", "无人驾驶矿卡规模化落地")
    assert "智能矿山" not in classify_topics("This outlook is mine to share", "General commentary")

    global_item = SourceItem(
        id="mg-1",
        camp="mining_global",
        source_id="global_mining_reports",
        source_name="国际矿业咨询研报",
        short_name="国际矿业研报",
        title="Harnessing AI to make mining safer",
        title_zh="",
        url="https://www.mckinsey.com/industries/metals-and-mining/our-insights/harnessing-ai",
        published_at="2026-11-26T09:00:00Z",
        raw_snippet="AI predictive maintenance lifts EBITDA by 10%.",
        topics=["智能矿山"],
    )
    china_item = SourceItem(
        id="mc-1",
        camp="mining_china",
        source_id="cn_smart_mining_policy",
        source_name="中国矿山安监与政策",
        short_name="矿山政策",
        title="国家矿山安全监察局印发非煤矿山智能化建设指南",
        title_zh="国家矿山安全监察局印发非煤矿山智能化建设指南",
        url="https://www.chinamine-safety.gov.cn/example",
        published_at="2026-11-27T09:00:00Z",
        raw_snippet="推动全国煤矿智能化产能占比不低于60%，无人驾驶矿卡超4000台。",
        topics=["智能矿山"],
    )
    items_path = tmp_path / "items.json"
    items_path.write_text(json.dumps([global_item.to_dict(), china_item.to_dict()], ensure_ascii=False), encoding="utf-8")
    health_path = tmp_path / "health.json"
    health_path.write_text("[]", encoding="utf-8")
    specials_dir = tmp_path / "specials"
    specials_dir.mkdir()

    bundle = run_analyze(
        items_path=items_path,
        health_path=health_path,
        briefs_path=tmp_path / "briefs.json",
        specials_dir=specials_dir,
        bundle_path=tmp_path / "site-bundle.json",
    )
    assert validate_site_bundle(bundle) == []
    assert bundle["stats"]["smart_mining_count"] == 2
    mining_briefs = [b for b in bundle["dual_briefs"] if b["topic"] == "智能矿山"]
    assert len(mining_briefs) == 1
    assert "全球与中国双视角" in mining_briefs[0]["headline"]
