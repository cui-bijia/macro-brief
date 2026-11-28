# MacroBrief · 私人双视角财经情报与研报分析站

专属于个人的移动端优先（PWA）宏观财经情报站，专注聚合 **高盛 / 摩根大通 / 摩根士丹利 / 贝莱德 / 桥水** 公开一手洞察 与 **央视网经济频道 / 央视财经 / 国家统计局 / 央行** 官方口径，自动去噪音并生成「华尔街 vs 央视/国内」双视角对比简报。

## 零成本 3 步上线到手机（GitHub Pages + 每日早 7:30 自动更新）

1. **在 GitHub 新建一个仓库**（例如 `macro-brief`），然后在本地 `D:\macro-brief` 执行推送：
   ```powershell
   cd D:\macro-brief
   git add .
   git commit -m "feat: initial MacroBrief V1"
   git remote add origin https://github.com/<你的用户名>/macro-brief.git
   git push -u origin main
   ```
2. **开启 GitHub Pages**：打开仓库页面 → **Settings → Pages → Build and deployment → Source** 选择 **`GitHub Actions`**。
3. **手机添加到主屏幕**：等待首次 Action 绿灯完成后，用手机浏览器打开 `https://<你的用户名>.github.io/macro-brief/`，点击「分享 → 添加到主屏幕」，即可像原生 App 一样每天早上直接刷最新一期！

> **可选增强（依然 \$0 费用）**：如果你在 https://aistudio.google.com/apikey 领了免费的 Free Tier Key，可添加到仓库的 **Settings → Secrets and variables → Actions → New repository secret**（名称填 `GEMINI_API_KEY`），每日定时任务会自动升级为 AI 中文精炼双视角对比；不填则默认用内置规则双视角引擎，完全不报错。

## 日常本地常用命令

```powershell
# 手动刷新公开源 + 导入 inbox 研报 + 生成站点数据
python -m pipeline.ingest
python -m pipeline.import_drop
python -m pipeline.analyze

# 本地开发预览（手机同一 Wi-Fi 可通过局域网 IP 直接打开）
npm --prefix web run dev

# 运行全套测试与生产构建
python -m pytest pipeline/tests -v
npm --prefix web run typecheck
npm --prefix web test -- --run
npm --prefix web run build
```

## 投递私人研报或 Gemini 网页版 Deep Research 报告

- 把 PDF / Markdown 放进 `content/inbox/`，再跑 `python -m pipeline.import_drop` + `python -m pipeline.analyze`；
- 把 Antigravity 生成的深度双视角专刊放进 `content/specials/`，提交推送后手机端 1 分钟内自动更新。
