# Page Studio

基于信息充足的 Markdown 内容生成可访问页面，并维护页面任务历史；同时提供一个独立的文件上传能力，直接返回访问链接。

## 定位

- 页面任务的唯一主输入是 Markdown
- 目标不是“改写内容”，而是把现有 Markdown 尽可能好地展示出来
- 是否需要额外图片，由 AI 或操作者自行决定
- 默认会尝试上传；如果没有 `publish.config.json`，则自动退回本地模式

## 目录结构

```text
page-studio/
  assets/
    favicon.svg
  config/
    publish.config.example.json
    publish.config.json
  designer/
    fetch_prompts.sh
    prompts/
    sites/
  scripts/
    create-task.mjs
    query-task.mjs
    delete-task.mjs
    regenerate-task.mjs
    publish-to-cos.mjs
    upload-file.mjs
  SKILL.md
  README.md
  package.json
```

发布后的站点结构：

```text
page-studio/
  favicon.svg
  index.html
  index.json
  latest.json
  pages/
    YYYYMMDD/
      <id>/
        index.md
        index.html
        meta.json
        assets/
  uploads/
    YYYYMMDD/
      <filename>
```

## 配置文件

使用 `config/publish.config.json` 作为发布配置。可以先从 `config/publish.config.example.json` 复制一份。

脚本会自动发现这个文件：

- 存在：默认上传并返回公网 URL
- 不存在：自动退回本地模式并返回 `file://` URL

示例：

```json
{
  "bucket": "your-bucket-1250000000",
  "region": "ap-shanghai",
  "endpoint": "https://cos.ap-shanghai.myqcloud.com",
  "customDomain": "https://pages.example.com",
  "uploadPrefix": "page-studio",
  "secretId": "AKID...",
  "secretKey": "REPLACE_ME",
  "overviewPath": "page-studio/index.html",
  "siteDir": "./output"
}
```

字段说明：

- `bucket`
  COS 桶名
- `region`
  COS 区域
- `endpoint`
  COS 的 S3 兼容 endpoint
- `customDomain`
  对外访问域名根
- `uploadPrefix`
  发布到桶中的根前缀，建议固定为 `page-studio`
- `secretId`
  腾讯云密钥 ID
- `secretKey`
  腾讯云密钥 Key
- `overviewPath`
  发布完成后的总览页路径
- `siteDir`
  本地站点输出目录

## 安装

```bash
cd skills/page-studio
npm install
```

建议 Node `>= 20`。

## 页面任务

### 输入要求

- `create-task` 只接受 Markdown 文件作为 `--report`
- 支持 `.md`、`.markdown`、`.mdx`
- 如果你现在手里只有纯文本或其他格式，请先整理成 Markdown，再执行创建

### 创建任务

```bash
node scripts/create-task.mjs \
  --report /abs/path/report.md \
  --page /abs/path/page.html \
  --asset /abs/path/poster.png \
  --title "页面标题" \
  --summary "一句摘要" \
  --tag exhibition \
  --tag retro
```

参数：

- `--report`
  必填。Markdown 文件
- `--page`
  必填。最终页面 HTML 文件
- `--asset`
  可重复。附带资源，会复制到任务目录 `assets/`
- `--title`
  可选。页面标题
- `--summary`
  可选。页面摘要
- `--tag`
  可重复。标签
- `--date`
  可选。指定日期目录，格式 `YYYYMMDD`
- `--id`
  可选。指定任务 id
- `--config`
  可选。显式指定配置文件路径
- `--no-upload`
  可选。即使发现配置，也只保留本地结果

创建后会输出：

- 任务目录
- 页面 URL
- Markdown 报告 URL
- 总览页 URL

### 查询任务

```bash
node scripts/query-task.mjs --id 6f1f2c8a
node scripts/query-task.mjs --date 20260424
node scripts/query-task.mjs --title 艺术展
```

### 删除任务

```bash
node scripts/delete-task.mjs --id 6f1f2c8a
```

可选：

- `--date`
  限定日期目录
- `--local-only`
  仅删除本地任务
- `--no-upload`
  禁止远程删除

### 重新生成任务

```bash
node scripts/regenerate-task.mjs --id 6f1f2c8a --page /abs/path/new-page.html
```

说明：

- 默认复用旧任务的 `index.md`
- 生成成功后删除旧任务
- 如果检测到配置，则默认重新上传
- 加 `--no-upload` 时仅本地重建

## 单独上传文件

如果你只是想上传一个文件并返回链接，用这个脚本：

```bash
node scripts/upload-file.mjs --file /abs/path/manual.pdf
```

可选：

```bash
node scripts/upload-file.mjs \
  --file /abs/path/manual.pdf \
  --name brochure.pdf \
  --date 20260424
```

行为：

- 本地落点：`page-studio/uploads/YYYYMMDD/<filename>`
- 如果配置存在：上传并返回公网链接
- 如果配置不存在：返回本地 `file://` 链接
- 如果显式加 `--no-upload`：只保存本地

参数：

- `--file`
  必填。待上传文件
- `--name`
  可选。覆盖上传后的文件名
- `--date`
  可选。指定日期目录
- `--config`
  可选。显式指定配置文件
- `--no-upload`
  可选。只做本地落盘

## 手动发布整个站点

```bash
node scripts/publish-to-cos.mjs
```

如果不想上传：

```bash
node scripts/publish-to-cos.mjs --no-upload
```

## 缓存策略

- `page-studio/index.json`
  `no-cache`
- `page-studio/latest.json`
  `no-cache`
- `page-studio/index.html`
  `public, max-age=300`
- 其他页面、报告、元数据、资源与上传文件
  `public, max-age=31536000, immutable`

## 说明

`designer/` 中保留了页面风格提示词资源，供生成页面时选择和复用。  
真实的 `publish.config.json` 含密钥，不应提交到仓库。
