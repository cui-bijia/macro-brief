# Spec: MacroBrief 私人双视角财经情报与研报分析站 — V1

## Assumptions (Surface Upfront)
1. **站点形态**：纯静态 Web App（PWA），手机浏览器打开即可“添加到主屏幕”获得类原生 App 体验，同时自动适配电脑宽屏阅读。
2. **零成本托管与定时更新**：代码托管在用户自己的 GitHub 仓库（公开或私有均可），通过免费 **GitHub Actions** 每天定时抓取并构建静态产物，部署到免费 **GitHub Pages** 或 **Cloudflare Pages**（\$0 服务器费）。
3. **零付费 API 策略**：
   - 自动定时跑分析时，支持**三级平滑降级**：① 若配置了免费层 `GEMINI_API_KEY`（Google AI Studio Free Tier，零绑卡），自动生成高质量中文摘要与「外资 vs 国内」双视角对比；② 若未配置任何 Key，自动启用确定性规则引擎（中英主题聚类 + 关键数字/标题/摘要提取 + 自动配对同主题中外视角），**绝不报错中断构建**；③ 在本地电脑用 Antigravity 可随时对任意热点或导入的 PDF / Google Docs 生成最高质量的深度专刊并覆盖/追加到站点。
4. **内容语言与合规**：统一展示清晰中文分析（英文原研报自动保留英文原标题 + 中文提炼要点 + 一手原文直链），仅采集公开官方来源，不构成任何投资建议（页面底部带个人研究免责声明）。
5. **私密访问**：V1 若托管到 Cloudflare Pages / 静态页，默认不含任何用户隐私或交易密钥，并支持可选的前端简易访问口令（防路人误点，非银行级加密）。

---

## Capability Map (Module Boundaries & Build Order)

| Module ID | Responsibility | Depends On |
| :--- | :--- | :--- |
| `ingest` | 抓取已验证的华尔街巨头与央视/国内权威公开一手源；清洗、去重、标准化输出至 `data/items.json`；支持 `content/inbox/` 本地 PDF / Markdown / Google Docs 导入 | — |
| `analyze` | 为条目归类主题（宏观利率 / 通胀就业 / AI与科技 / 能源大宗 / 股市策略 / 中国政策）、提炼核心观点与数据、配对生成「华尔街 vs 央视/国内」双视角对比卡片，输出 `data/briefs.json` 与 `data/site-bundle.json` | `ingest` |
| `web` | 移动端优先的编辑部风格（Editorial Magazine）PWA 前端：顶部切换「双视角对比 / 华尔街巨头 / 央视权威 / 深度专刊」、按主题筛选、全文检索、深浅护眼阅读模式、收藏书签（本地持久化）、原文跳转与数据更新时间展示 | `analyze` |

**Build Order**: `ingest` → `analyze` → `web` → CI/CD 定时发布流水线（`.github/workflows/daily-update.yml`）

---

## 1. Objective

打造一个专属于用户本人的「外资头部投行 vs 中国央视/官方权威」双视角财经研报与情报站（**MacroBrief**），解决日常刷财经信息噪音大、跨站翻英文研报与国内口径耗时的问题。

### Verified Public Data Sources (Live-Tested 2026-11-28, All HTTP 200)

| 阵营 | 来源名称 | 采集通道（公开免登录） | 实测状态 |
| :--- | :--- | :--- | :--- |
| **华尔街巨头** | **Goldman Sachs Insights**（高盛） | Google News RSS (`site:goldmansachs.com/insights`) + 官方页补充 | 200 OK（近 30 天 34 篇） |
| **华尔街巨头** | **J.P. Morgan Insights**（摩根大通） | Google News RSS (`site:jpmorgan.com/insights`) | 200 OK（近 30 天 42 篇） |
| **华尔街巨头** | **Morgan Stanley Ideas**（摩根士丹利） | 官方页 `morganstanley.com/ideas` 公开列表解析 + RSS | 200 OK |
| **华尔街巨头** | **BlackRock BII**（贝莱德智库） | Google News RSS (`site:blackrock.com/corporate/insights/blackrock-investment-institute`) | 200 OK（31 篇） |
| **华尔街巨头** | **Bridgewater Research**（桥水） | Google News RSS (`site:bridgewater.com/research-and-insights`) | 200 OK |
| **央视与国内权威** | **央视网经济频道**（CCTV Economy） | 官方 JSONP 接口 `economy_zixun_1.jsonp` + CCTV 财经 RSS | 200 OK（80–100 条） |
| **央视与国内权威** | **国家统计局 & 中国人民银行** | 官方域名限定 RSS (`site:stats.gov.cn OR site:pbc.gov.cn`) | 200 OK（100 条） |
| **个人主动导入** | **私人研报 / PDF / Google Docs** | 放入 `content/inbox/`（`.pdf`/`.md`/`.txt`）或由本地 Antigravity 通过 `gdrive`/`gdocs` 拉取导入 | 本地零风控 |

---

## 2. Tech Stack

- **Data & Analysis Pipeline (`pipeline/`)**:
  - Python `3.12+`（优先标准库 `urllib` / `xml.etree.ElementTree` / `json` / `re` / `dataclasses`，外加轻量依赖 `pypdf` 解析本地 PDF、`pytest` 跑测试）
  - 可选免费 AI 摘要：纯 HTTP 调用 Gemini API（仅在检测到环境变量 `GEMINI_API_KEY` 时启用，缺省自动无缝回退至规则抽取模式）
- **Frontend (`web/`)**:
  - React 19 + TypeScript 5 + Vite 6 + Tailwind CSS 4 + `lucide-react` 图标
  - PWA 支持（`manifest.webmanifest` + 图标，手机 Safari/Chrome 一键「添加到主屏幕」）
  - 设计方向（遵循高质量编辑部审美）：克制金融简报美学（类《经济学人》/ FT 暖纸白 + 深夜护眼暗黑模式切换、清晰的衬线/无衬线字号层级、外资深蓝 vs 央视赤红视觉阵营标识、手机单手底部导航栏、零花哨营销弹窗）
- **Automation & Hosting**:
  - GitHub Actions（每日北京时间早 07:30 自动执行 `ingest` → `analyze` → `web build` → 部署）
  - 静态托管：GitHub Pages 或 Cloudflare Pages（\$0/月）

---

## 3. Commands

```powershell
# Python 采集与分析流水线
python -m pip install -r pipeline/requirements.txt
python -m pipeline.ingest                          # 抓取全部公开源 -> data/items.json
python -m pipeline.import_drop                     # 导入 content/inbox/ 中的 PDF/MD -> data/items.json
python -m pipeline.analyze                         # 生成双视角对比与站点数据包 -> web/public/data/site-bundle.json
python -m pytest pipeline/tests -v                 # 跑 Python 单元测试

# 前端开发、测试与构建
npm --prefix web install
npm --prefix web run dev                           # 本地预览 (手机/电脑响应式)
npm --prefix web run typecheck                     # tsc --noEmit
npm --prefix web test -- --run                     # Vitest 单元测试
npm --prefix web run build                         # 生成静态产物 web/dist/
```

---

## 4. Project Structure

```text
D:\macro-brief\
├── AGENTS.md                        # Swarm 与 Agent 协作边界规则
├── SPEC.md                          # 本文档（V1 单一事实源）
├── docs/
│   └── intent/macro-brief-site.md   # 已确认项目意图书
├── content/
│   ├── inbox/                       # 手动放入研报 PDF / Markdown / 导出的 Google Docs
│   └── specials/                    # Antigravity 生成的深度双视角专刊（Markdown + YAML frontmatter）
├── data/
│   ├── sources.json                 # 公开数据源注册表（便于随时增删机构）
│   ├── items.json                   # 标准化后的全部去重情报条目
│   └── briefs.json                  # 自动/人工生成的双视角对比分析
├── pipeline/
│   ├── requirements.txt
│   ├── models.py                    # 统一数据结构与 Schema 校验
│   ├── ingest.py                    # 多源并发抓取 + 清洗 + 去重
│   ├── import_drop.py               # PDF/Markdown 本地研报导入器
│   ├── analyze.py                   # 主题分类 + 双视角配对 + 可选免费 Gemini 摘要 + 站点打包
│   └── tests/                       # pytest 单测（不依赖外网，全 Mock fixture）
├── web/
│   ├── package.json
│   ├── public/
│   │   ├── manifest.webmanifest     # 手机主屏 PWA 清单
│   │   └── data/site-bundle.json    # 构建与前端直接读取的静态数据包
│   └── src/
│       ├── types/brief.ts           # 与 pipeline 严格对齐的前端类型契约
│       ├── components/              # DualViewCard / SourceCard / FilterBar / DetailSheet / ThemeToggle
│       ├── pages/                   # 手机优先 4 Tab 视图（双视角 / 华尔街 / 央视权威 / 深度专刊）
│       └── __tests__/               # Vitest 组件与筛选逻辑测试
└── .github/
    └── workflows/daily-update.yml   # 每日定时采集、分析、测试并自动部署
```

---

## 5. Code Style & Data Contract

核心数据契约示例（`pipeline/models.py` 与 `web/src/types/brief.ts` 保持一一对应）：

```python
from dataclasses import dataclass, field
from typing import Literal

Camp = Literal["wall_street", "china_official", "personal_import"]

@dataclass(frozen=True)
class SourceItem:
    id: str                     # sha256(canonical_url)[:16]
    camp: Camp                  # "wall_street" | "china_official" | "personal_import"
    source_name: str            # e.g. "Goldman Sachs" | "央视财经" | "国家统计局"
    title: str                  # 原始标题
    title_zh: str               # 中文展示标题（中文源同 title）
    url: str                    # 一手原文链接（必填，不可为空）
    published_at: str           # ISO-8601 UTC 字符串
    topics: list[str]           # e.g. ["利率与央行", "AI与科技"]
    summary_zh: str             # 去噪音后的 2-3 句核心结论
    key_points: list[str]       # 3-5 条关键论据或硬数据
    stance: Literal["bullish", "cautious", "neutral", "policy"] = "neutral"
    is_ai_summarized: bool = False
```

- **命名约定**：Python 遵循 `snake_case` + 类型注解 + 严格模块拆分；TypeScript 开启 `strict: true`，禁止 `any` 与 `@ts-ignore`。
- **真实性铁律**：所有摘要不得捏造原文没有的数字；若原文未披露具体预测值，明确留空或标示「原文未披露具体数值」。

---

## 6. Testing Strategy

- **Python (`pytest`, `pipeline/tests/`)**：
  - 使用本地录制的 RSS/JSONP/HTML/Markdown fixture，确保离线 100% 可复现；
  - 覆盖：RSS & CCTV JSONP 解析、URL 规范化与去重、主题标签分类、无 API Key 时的规则降级配对、PDF/Markdown `inbox` 导入、最终 `site-bundle.json` schema 校验。
- **Frontend (`Vitest + Testing Library`, `web/src/__tests__/`)**：
  - 覆盖：Tab 切换（双视角 / 华尔街 / 央视权威 / 深度专刊）、主题筛选与搜索、空状态处理、书签收藏 `localStorage` 持久化、深浅模式切换。
- **Smoke / Build Check**：
  - 本地至少实跑一次真实 `python -m pipeline.ingest && python -m pipeline.analyze` 生成带真实当天数据的 `site-bundle.json`；
  - 执行 `npm --prefix web run typecheck && npm --prefix web test -- --run && npm --prefix web run build` 全绿，并用真实浏览器检查 390×844（手机竖屏）与 1440×900（桌面）无横向溢出与控制台报错。

---

## 7. Boundaries

- **Always**：
  - 每次改动后运行对应单测与类型检查；
  - 每条卡片必须保留可点击的一手原文链接与发布日期；
  - 单源请求失败时优雅降级（记录失败原因并在页面数据状态栏透明提示，绝不拖垮其他源）。
- **Ask First**：
  - 修改托管目标平台或启用公网自动推送前先征求确认；
  - 新增重型外部依赖或修改 `site-bundle.json` 顶层 schema。
- **Never**：
  - 绝不把任何 API Key、Token 或隐私文件写入仓库；
  - 绝不抓取付费墙/登录态受限站点；
  - 绝不删除或削弱已有测试断言；
  - 绝不向用户展示“直接买卖某只股票”的投资建议。

---

## 8. Success Criteria (V1 Done When)

1. `python -m pipeline.ingest` 成功从至少 3 家华尔街巨头 + 央视/国内权威官方源抓取并去重入库真实公开条目（≥ 20 条真实数据）。
2. `python -m pipeline.analyze` 在**不配置任何 API Key** 情况下也能无报错产出 `web/public/data/site-bundle.json`，且至少生成 3 组结构化「外资视角 vs 央视/国内视角」双视角对比卡片；同时支持接入 `GEMINI_API_KEY`（免费层）自动升级为 LLM 精炼中文分析。
3. 放入 `content/inbox/` 的任意 Markdown/PDF 测试文件可通过 `python -m pipeline.import_drop` 自动入库并出现在前端。
4. 移动端视口（390×844）打开页面无任何横向滚动条、首屏立即可见「今日双视角对比」卡片、底部 Tab 切换与筛选丝滑、深浅主题可切换、支持 PWA 清单配置。
5. `pytest`、`tsc --noEmit`、`vitest`、`vite build` 全部通过（0 error），且包含可直接启用的 `.github/workflows/daily-update.yml` 每日定时更新与发布配置。

---

## 9. Out of Scope (Deferred to V2)

- **付费研报 PDF 深度图表 OCR 与多页表格提取**：V1 先支持标准文本型 PDF 与 Markdown/Google Docs 导入，复杂扫描件 OCR 留到 V2。
- **邮件 / 微信 / Telegram 每日推送通知**：V1 专注做好手机网页端 + PWA 主屏体验，消息推送留到 V2。
- **全历史向量语义搜索（RAG）**：V1 使用轻量前端瞬时关键词 + 主题筛选，海量历史归档语义检索留到 V2。
- **语音播客版每日早报**：V1 专注图文高效速读，音频播报留到 V2（当前可直接配合 NotebookLM 实现）。

---

## 10. Open Questions (请你在拍板前确认这 2 个小问题)

1. **免费托管与自动更新平台**：你手头有没有 **GitHub 账号**（用来跑免费 GitHub Actions 每日定时更新 + 免费 GitHub Pages / Cloudflare Pages 给手机访问）？如果暂时不想立刻推公网，我们可以先在本地完整跑通 + 同一局域网手机扫码/IP 预览，随时一键推送上线。
2. **机构源名单与视觉风格**：当前默认包含 **高盛、摩根大通、摩根士丹利、贝莱德、桥水 + 央视财经/央视网经济 + 国家统计局/央行**，视觉风格默认走**「高端金融报刊编辑风」（暖纸白 + 护眼深色可切换，外资蓝 vs 央视红）**——有没有你想增删的机构，或者更偏好的界面风格？
