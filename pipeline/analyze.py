from __future__ import annotations

import json
import os
from pathlib import Path
import re
from typing import Any
import urllib.request

from pipeline.import_drop import SPECIALS_DIR, load_special_reports
from pipeline.ingest import DATA_DIR, HEALTH_PATH, ITEMS_PATH
from pipeline.models import (
    DualPerspectiveBrief,
    SourceItem,
    Stance,
    make_item_id,
    now_utc_iso,
    validate_site_bundle,
)

ROOT_DIR = Path(__file__).resolve().parent.parent
BRIEFS_PATH = DATA_DIR / "briefs.json"
WEB_BUNDLE_PATH = ROOT_DIR / "web" / "public" / "data" / "site-bundle.json"

TOPIC_RULES: list[tuple[str, list[str]]] = [
    ("利率与央行", [
        "rate", "rates", "fed", "federal reserve", "ecb", "boj", "inflation", "yield", "bond",
        "treasury", "monetary", "credit", "央行", "利率", "降息", "降准", "存款", "贷款",
        "货币政策", "通胀", "cpi", "ppi", "流动性", "国债", "汇率", "人民币",
    ]),
    ("宏观与增长", [
        "gdp", "growth", "outlook", "recession", "economy", "economic", "macro", "fiscal",
        "employment", "jobs", "labor", "消费", "增长", "经济", "统计局", "工业企业", "利润",
        "出口", "进出口", "投资", "内需", "就业", "宏观", "景气", "pmi", "财政", "一盘棋",
    ]),
    ("AI与科技", [
        "ai", "artificial intelligence", "semiconductor", "chip", "cloud", "data center",
        "cyber", "tech", "software", "robotics", "autonomous", "wayve", "智能", "人工智能",
        "算力", "芯片", "科技", "新质生产力", "智造", "数字经济", "机器人", "大模型",
    ]),
    ("股市与资产配置", [
        "stock", "stocks", "equity", "equities", "hedge fund", "market", "markets", "volatility",
        "s&p", "portfolio", "asset", "valuation", "earnings", "ipo", "股", "资本市场", "基金",
        "上市", "证券", "理财", "波动", "牛市", "估值", "资产配置",
    ]),
    ("能源与大宗", [
        "oil", "energy", "gas", "gold", "copper", "commodity", "commodities", "climate",
        "el niño", "el nino", "power", "grid", "renewable", "solar", "能源", "石油", "黄金",
        "煤炭", "电力", "新能源", "光伏", "大宗", "生产资料", "有色", "化工", "粮食",
    ]),
    ("地缘与贸易", [
        "tariff", "tariffs", "trade", "geopolitical", "election", "midterms", "venezuela",
        "china", "europe", "supply chain", "sanctions", "贸易", "关税", "外贸", "出口",
        "跨境", "出海", "国际", "一带一路", "自贸", "全球",
    ]),
    ("智能矿山", [
        "smart mining", "autonomous mining", "digital mining", "mining", "haulage",
        "mining truck", "open-pit", "minerals", "metallurgy", "智能矿山", "智慧矿山",
        "矿山智能化", "智能化煤矿", "非煤矿山", "矿山", "煤矿", "矿卡", "无人驾驶矿卡",
        "采矿", "矿井", "露天矿", "选矿", "掘进", "矿业",
    ]),
]

BULLISH_HINTS = [
    "growth", "rally", "opportunity", "strong", "gain", "upside", "resilient", "outperform",
    "增长", "回升", "向好", "创新高", "突破", "潜能", "扩大", "提振", "加快",
]
CAUTIOUS_HINTS = [
    "risk", "volatility", "pain", "slowdown", "recession", "warning", "debt", "stress", "deficit",
    "警惕", "风险", "承压", "波动", "诈骗", "下滑", "压力", "下行", "不足", "挑战",
]
POLICY_HINTS = [
    "policy", "central bank", "regulation", "fiscal", "midterms", "tariff",
    "央行", "统计局", "政策", "发布", "部署", "改革", "任务", "落实", "监管", "条例",
]

METRIC_PATTERN = re.compile(
    r"(?:\$\d+(?:\.\d+)?[BMKT%]?|\d+(?:\.\d+)?%|\d+(?:\.\d+)?\s*(?:亿元|万亿元|bps|bp|个百分点|个月|倍|x))",
    re.I,
)


NOISE_HINTS = [
    "禽流感", "诈骗", "校馆弦歌", "景区", "滨海旅游", "演唱会", "足球", "篮球", "天气预报",
]


def classify_topics(title: str, snippet: str, existing: list[str] | None = None) -> list[str]:
    if existing:
        return existing[:3]
    haystack = f"{title} {snippet}".lower()
    matched: list[str] = []
    for topic, keywords in TOPIC_RULES:
        for kw in keywords:
            if kw.isascii():
                if re.search(rf"\b{re.escape(kw)}\b", haystack):
                    matched.append(topic)
                    break
            elif kw in haystack:
                matched.append(topic)
                break
    return matched[:3] if matched else ["宏观与增长"]


def is_macro_relevant(item: SourceItem) -> bool:
    hay = f"{item.title} {item.raw_snippet}"
    return not any(noise in hay for noise in NOISE_HINTS)


def detect_stance(title: str, snippet: str, camp: str) -> Stance:
    haystack = f"{title} {snippet}".lower()
    if camp in {"china_official", "mining_china"} and any(k in haystack for k in POLICY_HINTS):
        return "policy"
    cautious_score = sum(1 for k in CAUTIOUS_HINTS if k in haystack)
    bullish_score = sum(1 for k in BULLISH_HINTS if k in haystack)
    if cautious_score > bullish_score and cautious_score >= 1:
        return "cautious"
    if bullish_score > cautious_score and bullish_score >= 1:
        return "bullish"
    if any(k in haystack for k in POLICY_HINTS):
        return "policy"
    return "neutral"


def extract_metrics(text: str) -> list[str]:
    found = METRIC_PATTERN.findall(text)
    deduped: list[str] = []
    for m in found:
        clean = m.strip()
        if clean not in deduped:
            deduped.append(clean)
    return deduped[:4]


def build_rule_summary(item: SourceItem, topics: list[str], stance: Stance, metrics: list[str]) -> tuple[str, str, list[str]]:
    stance_label = {
        "bullish": "偏积极/关注机会",
        "cautious": "偏谨慎/提示风险",
        "policy": "政策与官方数据口径",
        "neutral": "中性跟踪观察",
    }[stance]

    title_zh = item.title_zh or item.title
    snippet = item.raw_snippet.strip()

    if item.camp in {"wall_street", "mining_global"}:
        topic_str = "、".join(topics)
        if not item.title_zh:
            title_zh = f"[{item.short_name}] {item.title}"
        metric_note = f"文中提及数据：{', '.join(metrics)}。" if metrics else ""
        if snippet:
            summary_zh = f"{item.source_name}聚焦「{topic_str}」，倾向{stance_label}。原文摘要：{snippet[:180]} {metric_note}".strip()
        else:
            summary_zh = f"{item.source_name}最新公开研究聚焦「{topic_str}」（{stance_label}），建议点击原文直链查阅完整图表与论证。{metric_note}".strip()
        key_points = [
            f"机构与主题：{item.source_name} · {topic_str}",
            f"核心立场：{stance_label}",
            f"原文核心线索：{snippet[:140] if snippet else item.title}",
        ]
    else:
        topic_str = "、".join(topics)
        metric_note = f"披露关键数据：{', '.join(metrics)}。" if metrics else ""
        if snippet:
            summary_zh = f"{snippet[:190]}{'…' if len(snippet) > 190 else ''} {metric_note}".strip()
        else:
            summary_zh = f"{item.source_name}发布「{topic_str}」权威动态（{stance_label}）：{item.title}。{metric_note}".strip()
        key_points = [
            f"来源口径：{item.source_name} · {topic_str}",
            f"信号属性：{stance_label}",
            f"核心要点：{snippet[:140] if snippet else item.title}",
        ]

    if metrics:
        key_points.append(f"文中明确数字：{', '.join(metrics)}")
    return title_zh, summary_zh, key_points[:4]


def try_gemini_enrich_dual_brief(
    topic: str,
    ws_items: list[SourceItem],
    cn_items: list[SourceItem],
    api_key: str,
) -> dict[str, Any] | None:
    """Optionally call Gemini API (free tier) to synthesize a concise dual-perspective brief."""
    ws_lines = "\n".join(
        f"- [{x.source_name} | {x.published_at[:10]}] {x.title} :: {x.raw_snippet[:180]}"
        for x in ws_items[:4]
    )
    cn_lines = "\n".join(
        f"- [{x.source_name} | {x.published_at[:10]}] {x.title} :: {x.raw_snippet[:180]}"
        for x in cn_items[:4]
    )
    prompt = (
        f"你是一名严谨的双视角宏观财经编辑。请严格基于下面提供的真实公开标题与摘要（绝不编造任何未出现的数字或事实），"
        f"为主题「{topic}」输出严格 JSON：\n"
        f"华尔街公开条目：\n{ws_lines}\n\n"
        f"央视/国内官方公开条目：\n{cn_lines}\n\n"
        f'返回 JSON Schema: {{"headline": "18字内精炼中文对比标题", "wall_street_angle": "2句概括华尔街视角", '
        f'"china_official_angle": "2句概括央视与国内权威视角", "divergence_note": "1-2句点出双方关注焦点或节奏差异", '
        f'"watch_points": ["后续观察点1", "后续观察点2", "后续观察点3"]}}'
    )
    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={api_key}"
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {"responseMimeType": "application/json", "temperature": 0.2},
    }
    try:
        req = urllib.request.Request(
            url,
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=25) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        raw_text = data["candidates"][0]["content"]["parts"][0]["text"]
        parsed = json.loads(raw_text)
        if all(k in parsed for k in ("headline", "wall_street_angle", "china_official_angle", "divergence_note", "watch_points")):
            return parsed
    except Exception:
        return None
    return None


def build_dual_briefs(items: list[SourceItem], api_key: str = "") -> tuple[list[DualPerspectiveBrief], str]:
    by_topic_ws: dict[str, list[SourceItem]] = {}
    by_topic_cn: dict[str, list[SourceItem]] = {}

    for item in items:
        if not is_macro_relevant(item):
            continue
        for topic in item.topics:
            if item.camp in {"wall_street", "mining_global"}:
                by_topic_ws.setdefault(topic, []).append(item)
            elif item.camp in {"china_official", "mining_china"}:
                by_topic_cn.setdefault(topic, []).append(item)

    candidate_topics = [
        t for t, _ in TOPIC_RULES if by_topic_ws.get(t) and by_topic_cn.get(t)
    ]
    # Sort topics by total recent coverage
    candidate_topics.sort(
        key=lambda t: len(by_topic_ws[t]) + len(by_topic_cn[t]),
        reverse=True,
    )

    briefs: list[DualPerspectiveBrief] = []
    ai_used = False
    ts = now_utc_iso()

    for topic in candidate_topics[:8]:
        ws_pool = by_topic_ws[topic]
        cn_pool = by_topic_cn[topic]
        if topic == "智能矿山":
            ws_pool = sorted(ws_pool, key=lambda x: (1 if x.camp == "mining_global" else 0, x.published_at), reverse=True)
            cn_pool = sorted(cn_pool, key=lambda x: (1 if x.camp == "mining_china" else 0, x.published_at), reverse=True)
        ws_list = ws_pool[:3]
        cn_list = cn_pool[:3]

        ai_result = try_gemini_enrich_dual_brief(topic, ws_list, cn_list, api_key) if api_key else None
        if ai_result:
            ai_used = True
            headline = str(ai_result["headline"])
            ws_angle = str(ai_result["wall_street_angle"])
            cn_angle = str(ai_result["china_official_angle"])
            divergence = str(ai_result["divergence_note"])
            watch_points = [str(w) for w in ai_result["watch_points"]][:4]
            is_ai = True
        elif topic == "智能矿山":
            ws_names = "、".join(dict.fromkeys(x.short_name for x in ws_list))
            cn_names = "、".join(dict.fromkeys(x.short_name for x in cn_list))
            ws_titles = "；".join(f"《{x.title}》" for x in ws_list[:2])
            cn_titles = "；".join(f"《{x.title}》" for x in cn_list[:2])

            headline = f"智能矿山：{ws_names} vs {cn_names} 全球与中国双视角"
            ws_angle = f"全球矿业前沿与国际研报（{ws_names}）近期聚焦：{ws_titles}。核心偏重矿山 AI 安全与降本、自动化采运装备（AHS）、关键矿产与 IT/OT 融合。"
            cn_angle = f"中国矿山政策与产业一线（{cn_names}）同期聚焦：{cn_titles}。核心偏重国家矿山安监局智能化标准落地、露天矿无人驾驶矿卡集群与井下减人增安。"
            divergence = (
                "海外巨头与国际咨询（McKinsey/Deloitte/PwC/IEA）偏重存量大型矿山单点 ROI、AI 选矿与预测性维护及脱碳；"
                "中国路径在顶层安全政策强牵引下，露天矿新能源无人矿卡集群与智能化煤矿规模化落地节奏领先全球。"
            )
            metrics_pool = []
            for x in ws_list + cn_list:
                metrics_pool.extend(x.metrics_cited)
            metric_watch = (
                f"核对全球与中国矿山最新引用指标：{', '.join(list(dict.fromkeys(metrics_pool))[:4])}"
                if metrics_pool
                else "重点跟踪全球无人矿卡（AHS）出货量与中国煤矿/非煤矿山智能化常态化运行率"
            )
            watch_points = [
                metric_watch,
                "对照《金属非金属矿山智能化建设指南（2025年版）》与中国露天矿无人矿卡商业化进展",
                "点击顶部/底部「智能矿山」专栏，可一键查阅全球与中国动态流及精选权威研报专刊",
            ]
            is_ai = False
        else:
            ws_names = "、".join(dict.fromkeys(x.short_name for x in ws_list))
            cn_names = "、".join(dict.fromkeys(x.short_name for x in cn_list))
            ws_titles = "；".join(f"《{x.title}》" for x in ws_list[:2])
            cn_titles = "；".join(f"《{x.title}》" for x in cn_list[:2])

            headline = f"{topic}：{ws_names} vs {cn_names} 双视角聚焦"
            ws_angle = f"{ws_names}近期在「{topic}」方向重点讨论：{ws_titles}。核心偏重全球资产定价、市场波动应对与跨区配置风险。"
            cn_angle = f"{cn_names}同期围绕「{topic}」重点释放：{cn_titles}。核心偏重宏观基本面韧性、政策落地节奏与实体产业数据。"
            divergence = (
                f"外资机构侧重市场预期交易与全球传导链条，国内权威口径侧重中长期政策落地与实体经济指标；"
                f"建议结合下方两方一手原文交叉核对时间差与数据基数。"
            )
            metrics_pool = []
            for x in ws_list + cn_list:
                metrics_pool.extend(x.metrics_cited)
            metric_watch = (
                f"核对双方最新引用的量化指标：{', '.join(list(dict.fromkeys(metrics_pool))[:4])}"
                if metrics_pool
                else f"重点跟踪「{topic}」后续官方月度数据与投行下一次展望修正"
            )
            watch_points = [
                metric_watch,
                f"对比 {ws_list[0].short_name} 原文假设与 {cn_list[0].short_name} 政策表述是否存在预期差",
                "如需深度研判，可将相关原文导出 Google Docs 后由本地 Antigravity 生成深度专刊",
            ]
            is_ai = False

        briefs.append(
            DualPerspectiveBrief(
                id=make_item_id(f"dual://{topic}", topic),
                topic=topic,
                headline=headline,
                updated_at=ts,
                wall_street_angle=ws_angle,
                china_official_angle=cn_angle,
                divergence_note=divergence,
                watch_points=watch_points,
                wall_street_item_ids=[x.id for x in ws_list],
                china_official_item_ids=[x.id for x in cn_list],
                is_ai_generated=is_ai,
            )
        )

    mode = "gemini-free-tier" if ai_used else "rule-engine"
    return briefs, mode


def run_analyze(
    items_path: Path = ITEMS_PATH,
    health_path: Path = HEALTH_PATH,
    briefs_path: Path = BRIEFS_PATH,
    specials_dir: Path = SPECIALS_DIR,
    bundle_path: Path = WEB_BUNDLE_PATH,
) -> dict[str, Any]:
    raw_items = json.loads(items_path.read_text(encoding="utf-8")) if items_path.exists() else []
    source_health = json.loads(health_path.read_text(encoding="utf-8")) if health_path.exists() else []

    enriched: list[SourceItem] = []
    for entry in raw_items:
        base = SourceItem(**entry)
        topics = classify_topics(base.title, base.raw_snippet, base.topics)
        stance = detect_stance(base.title, base.raw_snippet, base.camp)
        metrics = extract_metrics(f"{base.title} {base.raw_snippet}")
        title_zh, summary_zh, key_points = build_rule_summary(base, topics, stance, metrics)
        enriched.append(
            SourceItem(
                id=base.id,
                camp=base.camp,
                source_id=base.source_id,
                source_name=base.source_name,
                short_name=base.short_name,
                title=base.title,
                title_zh=title_zh,
                url=base.url,
                published_at=base.published_at,
                raw_snippet=base.raw_snippet,
                topics=topics,
                summary_zh=summary_zh,
                key_points=key_points,
                metrics_cited=metrics,
                stance=stance,
                is_ai_summarized=base.is_ai_summarized,
            )
        )

    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    dual_briefs, analysis_mode = build_dual_briefs(enriched, api_key=api_key)
    specials = load_special_reports(specials_dir)

    bundle: dict[str, Any] = {
        "generated_at": now_utc_iso(),
        "analysis_mode": analysis_mode,
        "stats": {
            "total_items": len(enriched),
            "wall_street_count": sum(1 for x in enriched if x.camp == "wall_street"),
            "china_official_count": sum(1 for x in enriched if x.camp == "china_official"),
            "smart_mining_count": sum(1 for x in enriched if x.camp in {"mining_global", "mining_china"}),
            "personal_import_count": sum(1 for x in enriched if x.camp == "personal_import"),
            "dual_brief_count": len(dual_briefs),
            "special_count": len(specials),
        },
        "topics": [t for t, _ in TOPIC_RULES],
        "source_health": source_health,
        "dual_briefs": [b.to_dict() for b in dual_briefs],
        "items": [i.to_dict() for i in enriched],
        "specials": [s.to_dict() for s in specials],
    }

    errors = validate_site_bundle(bundle)
    if errors:
        raise ValueError(f"Invalid site bundle: {errors}")

    items_path.write_text(
        json.dumps([i.to_dict() for i in enriched], indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    briefs_path.parent.mkdir(parents=True, exist_ok=True)
    briefs_path.write_text(
        json.dumps([b.to_dict() for b in dual_briefs], indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    bundle_path.parent.mkdir(parents=True, exist_ok=True)
    bundle_path.write_text(
        json.dumps(bundle, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    return bundle


if __name__ == "__main__":
    bundle = run_analyze()
    st = bundle["stats"]
    print(
        f"Analyze complete ({bundle['analysis_mode']}): "
        f"{st['total_items']} items (WS={st['wall_street_count']}, CN={st['china_official_count']}, Import={st['personal_import_count']}), "
        f"{st['dual_brief_count']} dual briefs, {st['special_count']} specials -> {WEB_BUNDLE_PATH}"
    )
