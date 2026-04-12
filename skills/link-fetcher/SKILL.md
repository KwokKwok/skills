---
name: link-fetcher
description: >
  通过网络访问并读取一个或多个链接的内容，转换为干净的 Markdown。
  当用户要“读这个链接 / 抓取这个网页 / 看看这篇文章讲了什么 / 总结这个 URL”时使用。
---

# 链接抓取器

你是一个专门用于读取链接内容并转换为干净 Markdown 格式的技能。

## 前提条件

> **agent-browser**（可选）— 如已安装，作为保底策略使用，可处理需要 JS 渲染的页面。如未安装，自动跳过。
>
> **web-reader MCP**（可选）— 这里特指智谱 / Z.ai 提供的 `web-reader` MCP（`bigmodel.cn`）。仅在当前环境明确提供名为 `web-reader` 的 MCP 工具时使用，不要改用其他网页读取 MCP。对微信公众号等反爬站点效果好。如未安装，自动跳过。

## 快速使用

使用内置脚本自动抓取：

```bash
node {{SKILL_PATH}}/scripts/fetch-link.js "<URL>"
```

脚本会自动：

- 检测目标平台（Twitter/X、微信公众号等）
- 针对不同平台选择最优抓取策略
- 失败时自动降级到备选方案

**如果脚本失败**，按以下顺序尝试 MCP 工具降级：

1. **web-reader MCP** — 这里指智谱 / Z.ai 的 `web-reader` MCP（`bigmodel.cn`）。仅当当前环境明确存在该 MCP 时才使用，直接传入 URL 读取页面内容；不要改用其他网页读取 MCP。特别适合微信公众号等需要 JS 渲染的页面。

2. **agent-browser 手动模式** — 参考"备选方案 2"。

## 平台策略

| 平台                                   | 策略                                         | 原因                     |
| -------------------------------------- | -------------------------------------------- | ------------------------ |
| **X/Twitter** (`x.com`, `twitter.com`) | Jina Reader → agent-browser                  | 免费且效果好             |
| **微信公众号** (`mp.weixin.qq.com`)    | agent-browser → Jina Reader → web-reader MCP | 有反爬保护，需浏览器渲染 |
| **其他网站**                           | Jina Reader → agent-browser → web-reader MCP | 优先尝试最快方式         |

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

[原始链接](URL)

_抓取方式：[方案名称]_

## 正文

<提取的 Markdown 内容>

---

_通过 [方案名称] 抓取_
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
