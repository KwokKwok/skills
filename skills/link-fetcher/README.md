# 链接抓取器 (Link Fetcher)

给 AI 一个"读链接"的能力。分享任何 URL，自动抓取并转为干净的 Markdown。

## 为什么需要这个 Skill

AI 本身很难直接读取网页内容——尤其是这些场景：

- **社交媒体**：X/Twitter 推文、微信公众号文章，直接 curl 拿不到内容
- **反爬网站**：需要浏览器渲染才能获取完整内容
- **格式混乱**：拿到 HTML 还得清洗成可读的 Markdown

这个 Skill 把这些问题封装好了。AI 只需跑一个脚本，自动选择最优策略、自动降级、自动转格式。

## 安装

建议全局安装，所有项目通用：

```bash
npx skills add https://github.com/KwokKwok/skills --skill link-fetcher -g
```

> 纯 Node.js 原生模块实现，无外部依赖，无需运行 `npm install`。

## 使用

安装后，直接对 AI 说：

```
读一下这个链接 https://x.com/someone/status/123456
```

```
获取这篇文章的内容 https://mp.weixin.qq.com/s/xxxxx
```

```
fetch this article https://example.com/blog/post
```

AI 会自动调用 Skill 完成抓取。

## 平台策略

不同平台使用不同的抓取策略，失败时自动降级：

| 平台           | 策略                        | 原因                     |
| -------------- | --------------------------- | ------------------------ |
| **X/Twitter**  | Jina Reader → agent-browser | 免费且效果好             |
| **微信公众号** | agent-browser → Jina Reader → web-reader MCP | 有反爬保护，需浏览器渲染 |
| **其他网站**   | Jina Reader → agent-browser → web-reader MCP | 优先尝试最快方式         |

### 抓取方案说明

- **Jina Reader** — 免费的网页转 Markdown 服务，速度快，大部分网站效果好
- **agent-browser**（可选）— 无头浏览器抓取，处理需要 JS 渲染的页面（如微信公众号）。未安装此 Skill 时策略表中的 agent-browser 会自动跳过，不影响抓取
- **web-reader MCP**（可选）— 智谱 BigModel 提供的网页读取 MCP 工具，对微信公众号等反爬站点效果好。未安装时自动跳过

## 技术实现

纯 JavaScript，使用 Node.js 原生模块，无外部依赖。

```
scripts/
└── fetch-link.js    # 智能抓取脚本（平台识别 + 多策略降级）
```
