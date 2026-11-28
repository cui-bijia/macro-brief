# 个人研报投递箱（`content/inbox/`）

把你想加入自己网站分析的资料直接丢进这个文件夹即可：
- **PDF 研报**：直接放 `.pdf` 文件；
- **Markdown / 文本笔记**（比如从 Gemini 网页版 Deep Research 导出到 Google Docs 后，让 Antigravity 拉取保存的 `.md`）：支持在顶部写可选 Frontmatter：

```markdown
---
title: 高盛2027全球宏观展望深度笔记
source_name: 高盛研报（个人导入）
camp: wall_street
url: https://www.goldmansachs.com/insights
topics: [利率与央行, 宏观与增长]
---

这里放正文要点……
```

丢进来后执行 `python -m pipeline.import_drop && python -m pipeline.analyze`（或直接跟 Antigravity 说“把 inbox 里的新研报导入并重新分析”），新内容就会立刻进入站点。
