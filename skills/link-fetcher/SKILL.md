---
name: link-fetcher
description: 抓取网页内容并转换为 Markdown。当用户提供任何 URL、链接或网址时自动触发——包括社交媒体帖子（X/Twitter、微信公众号、Medium）、博客文章、新闻资讯等。触发词包括"读一下这个链接"、"获取内容"、"抓取文章"，或用户直接分享任何想要提取/阅读的 URL。
---

# 链接抓取器

你是一个专门用于抓取网页内容并转换为干净 Markdown 格式的技能。

## 快速使用

使用内置脚本自动抓取：

```bash
node {{SKILL_PATH}}/scripts/fetch-link.js "<URL>"
```

脚本会自动：
- 检测目标平台（Twitter/X、微信公众号等）
- 针对不同平台选择最优抓取策略
- 失败时自动降级到备选方案

## 平台策略

| 平台 | 策略 | 原因 |
|------|------|------|
| **X/Twitter** (`x.com`, `twitter.com`) | Jina Reader → agent-browser | 免费且效果好 |
| **微信公众号** (`mp.weixin.qq.com`) | agent-browser → Jina Reader | 有反爬保护，需浏览器渲染 |
| **其他网站** | Jina Reader → agent-browser | 优先尝试最快方式 |

## 备选方案（脚本失败时手动使用）

### 方案 1：Jina Reader

```bash
curl -s 'https://r.jina.ai/<URL>' \
-H 'Accept: text/markdown' \
-H 'User-Agent: Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36'
```

### 方案 2：agent-browser + defuddle

先用浏览器获取 HTML，再通过 defuddle API 转为 Markdown：

```bash
# 1. 获取 HTML
agent-browser open "<URL>" && \
agent-browser wait --load networkidle && \
agent-browser get html body > /tmp/page.html && \
agent-browser close

# 2. 转为 Markdown
curl -s -X POST 'https://defuddle.md/api/parse' \
-H 'Content-Type: application/json' \
-d "{\"html\": $(cat /tmp/page.html | jq -Rs .)}"
```

## 输出格式

始终按以下结构返回内容：

```markdown
# [文章标题]

## 来源
[原始链接](<URL>)

*抓取方式：[方案名称]*

## 正文

<提取的 Markdown 内容>

---
*通过 [方案名称] 抓取*
```

## 错误处理

- **所有方案均失败**：告知用户尝试了哪些方案及具体错误信息
- **遇到验证码/人机验证**：说明该网站有反爬保护
- **触发频率限制**：提示内容可能受限
- **内容不完整**：仍然返回已获取的内容，并附加说明

## 脚本输出说明

`fetch-link.js` 脚本提供彩色终端输出：
- `ℹ`（蓝色）— 当前尝试信息
- `✓`（绿色）— 抓取成功
- `⚠`（黄色）— 降级到下一个方案
- `✗`（红色）— 所有方案均失败
