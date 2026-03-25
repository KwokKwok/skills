# designprompts.dev 抓取与维护手册

## 适用范围
- 站点：`https://www.designprompts.dev/`
- 目标：稳定获取 30 个风格提示词，写入 `prompts/*.md`
- 统一输出格式：

```md
# Style Name

**Description**: ...

**Mode**: Light/Dark
**Typography**: Sans-serif/Serif/Mono

---

<role>...</role>
<design-system>...</design-system>
```

---

## 标准流程（必须遵守）

1. 打开站点并等待加载完成
2. 用**按钮文本**点击风格（不要依赖 `@eXX`）
3. 点击 `Get Prompt`
4. 用 `agent-browser eval 'document.body.innerText'` 获取文本
5. 先 `json.loads` 解析输出（如果是 JSON 字符串）
6. 只提取 `<role> ... </design-system>`
7. 写入 `prompts/{slug}.md`，并写入可靠的 `Mode/Typography` 元数据

---

## 问题与解决方案（已验证）

### 问题 1：抓到错误风格或点不到按钮
- 现象：文件名是 A 风格，正文却是 B 风格
- 原因：页面更新后 ref (`@eXX`) 会变化
- 解决：统一改成按按钮文本点击（exact + includes 双匹配）
- 验证：抓取后检查标题和文件 slug 是否一致

### 问题 2：文件里出现大量 `\n`、引号、导航噪音
- 现象：`Description` 出现整页导航，正文一整行转义文本
- 原因：`agent-browser eval` 输出常是 JSON 字符串，未反序列化
- 解决：先 `json.loads`，再处理文本
- 验证：文件中不应出现 `design/prompts`、`Copy Prompt`、`Press Esc to close`

### 问题 3：正文重复或尾部脏数据
- 现象：`<role>` 出现两次，或末尾有弹窗关闭提示
- 原因：直接写入整页文本，未裁剪边界
- 解决：只保留 `<role>[\s\S]*?</design-system>`
- 验证：每个文件恰好 1 个 `<role>` 和 1 个 `</design-system>`

### 问题 4：Description 过于简单（如 `Xxx design style`）
- 现象：描述明显是占位值
- 原因：描述抽取规则过严，误过滤真实句子
- 解决：
  - 放宽过滤规则（不要把 `light/dark/sans/serif` 作为全局禁词）
  - 仅过滤导航词和纯标签词
  - 未命中时才回退占位文案
- 验证：定期扫出占位描述并重抓

### 问题 5：单文件正文缺失（无 `<role>`）
- 现象：只有文件头，没有提示词正文
- 原因：抓取时弹窗未完成加载或浏览器状态异常
- 解决：按风格单独重抓，不整批重跑
- 验证：`<role>` 与 `</design-system>` 都存在

---

## 回归检查清单

每次批量抓取后执行：

1. 结构检查：每个文件都包含且只包含一个 `<role>` 和 `</design-system>`
2. 噪音检查：不包含 `design/prompts`、`Copy Prompt`、`Press Esc to close`
3. 头部检查：`Description/Mode/Typography` 三字段存在
4. 占位描述检查：不存在 `**Description**: ... design style`（除非人工确认保留）

---

## 相关文件

- 批量脚本：`fetch_prompts.sh`
- 风格提示词：`prompts/*.md`
- 技能主文件：`SKILL.md`
