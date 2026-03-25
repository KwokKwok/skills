# 网页设计技能 (Webpage Designer)

将用户内容转化为专业网页的 AI 技能。基于 [designprompts.dev](https://www.designprompts.dev/) 的 30 个设计风格提示词生成网页代码。

## 为什么需要这个 Skill

AI 当然可以直接生成网页代码——但实际效果往往不理想：

- **风格描述模糊**：即使告诉 AI「做一个好看的首页」，它也容易生成千篇一律的样式
- **视觉质量不稳定**：不同对话中，同一风格的输出可能差异很大
- **缺少系统约束**：AI 生成的代码缺乏统一的设计系统指导，组件风格难以保持一致

这个 Skill 把 **designprompts.dev** 上的 30 个经过验证的设计风格提示词固化成本地文件。AI 不需要每次都临时组织风格描述，只需要选择对应的提示词，就能稳定地产出符合特定设计语言的网页。

---

## 提示词来源

所有风格提示词来自 [designprompts.dev](https://www.designprompts.dev/) 网站。

该站点提供了丰富的网页设计风格提示词，每个提示词包含：

- `<role>`：AI 在生成网页时扮演的设计角色
- `<design-system>`：详细的视觉设计规范（颜色、字体、间距、组件风格等）

这些提示词经过清洗和处理后，存储在 `prompts/` 目录下。

---

## 已接入的风格

目前共有 **30 种设计风格**：

| 分类      | 风格                                                                                                                                      |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| 极简      | `monochrome`, `swiss-minimalist`, `minimal-dark`                                                                                          |
| 科技/SaaS | `saas`, `professional`, `enterprise`, `modern-dark`                                                                                       |
| 复古      | `retro`, `vaporwave`, `art-deco`, `newsprint`                                                                                             |
| 学术      | `academia`, `newsprint`                                                                                                                   |
| 自然      | `botanical`, `organic`                                                                                                                    |
| 实验/艺术 | `bauhaus`, `neo-brutalism`, `maximalism`, `kinetic`                                                                                       |
| 开发者    | `terminal`, `modern-dark`                                                                                                                 |
| 未来感    | `cyberpunk`, `web3`                                                                                                                       |
| 其他      | `flat-design`, `industrial`, `luxury`, `claymorphism`, `neumorphism`, `material-design`, `playful-geometric`, `sketch`, `bold-typography` |

---

## 快速使用

### 安装

```bash
npx skills add https://github.com/KwokKwok/skills --skill webpage-designer -g
```

---

### 使用方式

在 Claude Code 中，直接告诉 Agent 你想要什么样的网页：

```
帮我做一个首页，内容是：XXX公司，提供YYY服务，面向ZZZ用户
```

Agent 会：

1. 分析你的内容（主题、行业、受众）
2. 根据内容语义自动选择最合适的风格
3. 加载对应的风格提示词
4. 按照提示词中的设计规范生成网页代码

如果你想指定风格，也可以直接说：

```
帮我做一个首页，用 cyberpunk 风格
```

### 指定技术要求

如果你有特定的技术要求（如产出模式或技术栈），可以在描述中注明：

- **单文件 HTML**（默认）：`index.html`，内嵌样式和脚本
- **分离文件**：`index.html` + `styles.css` + `script.js`
- **指定技术栈**：如 React / Next.js / Vue / Svelte

示例：

```
帮我做一个落地页，技术栈用 Next.js + Tailwind
```

---

## 功能

- **风格选择** — 用户可指定风格，也可让 Agent 根据内容语义自动从 30 种风格中选择最合适的
- **内容映射** — 将用户输入转化为页面信息架构（Hero / 功能区 / 证据区 / CTA）
- **多模式输出** — 支持独立 HTML、分离文件、指定技术栈
- **响应式** — 生成移动端适配的网页
- **设计一致性** — 基于提示词中的 design-system 确保视觉统一

---

## 仓库结构

```
webpage-designer/
├── SKILL.md                 # 技能定义文档
├── README.md                # 本文件
├── fetch_prompts.sh         # 批量抓取提示词脚本
├── prompts/                 # 30 个风格提示词
│   ├── cyberpunk.md
│   ├── neo-brutalism.md
│   ├── swiss-minimalist.md
│   └── ...
└── sites/                   # 站点来源文档
    └── designprompts.dev.md
```

---

## 维护说明

### 更新提示词

如果 designprompts.dev 有新增风格，可以使用 `fetch_prompts.sh` 批量抓取：

```bash
./fetch_prompts.sh
```

抓取后会进行清洗处理，确保输出格式统一：

```md
# Style Name

**Description**: ...

**Mode**: Light/Dark
**Typography**: Sans-serif/Serif/Mono

---

<role>...</role>
<design-system>...</design-system>
```

### 回归检查

每次更新后执行检查：

1. 结构检查：每个文件包含且只包含一个 `<role>` 和 `</design-system>`
2. 噪音检查：不包含 `design/prompts`、`Copy Prompt` 等无关内容
3. 头部检查：`Description/Mode/Typography` 三字段存在

---

## 技术实现

- **提示词格式**：Markdown，每个风格独立文件
- **抓取脚本**：Bash + 浏览器自动化
- **清洗规则**：正则提取 + JSON 反序列化

```
fetch_prompts.sh          # 批量抓取脚本
prompts/*.md              # 30 个风格提示词
sites/designprompts.dev.md # 站点抓取手册
```
