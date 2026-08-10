---
name: page-studio
description: 基于信息充足的 Markdown 内容生成可访问的精美页面，并支持页面任务的查询、删除、重新生成。并顺便支持独立文件上传后返回访问链接。适用于“把这份 markdown 做成网页并发布”“根据 markdown 生成页面并给我链接”“查询历史页面任务”“删除页面任务”“重新生成一版页面”“上传这个文件并给我访问链接”等场景。
---

# Page Studio

把 Markdown 内容尽可能好地展示成页面，并在需要时直接发布。

## 核心边界

- 输入事实源必须是信息充足的 Markdown
- 网页是对 Markdown 的展示层，不负责替代内容本身
- 是否生成配图由 AI 自行判断，只要确实能提升展示效果
- 页面任务支持查询、删除、重新生成
- 除页面任务外，还支持单独上传一个文件并返回访问链接

## 输入规则

1. 创建页面任务时，只接受 Markdown 作为任务主文档来源
2. 如果用户给的是一段 Markdown 文本，先把它写成临时 `.md` 文件再继续
3. 如果用户给的内容不是 Markdown，不要直接创建任务；先要求或整理成 Markdown 后再继续
4. Markdown 不要求固定模板，但必须信息充分、层次清楚、能够独立说明任务

## 页面任务

创建页面任务时：

1. 以 Markdown 为唯一主输入
2. 生成最终页面 HTML
3. 如有必要，自行生成或整理配图并作为资产
4. 写入任务目录下的：
   - `index.md`
   - `index.html`
   - `meta.json`
   - `assets/*`
5. 更新总览索引
6. 返回页面链接、总览链接、任务目录和关键交付物链接

## 上传行为

- 默认优先上传
- 如果配置存在，则返回公网 URL
- 如果配置不存在，则自动退回本地模式并返回 `file://` URL
- 如果用户明确说不要上传，则强制本地模式

## 历史任务

- 查询：按 `id`、日期、标题关键词查找页面任务
- 删除：删除任务目录并更新总览索引；在远程上下文下同步删除远程对象
- 重新生成：以旧任务的 `index.md` 为基础重新生成一版新页面，再删除旧任务

## 单独上传文件

当用户不是要生成页面，而只是想“上传一个文件并返回链接”时：

- 使用独立上传流程
- 把文件放到 `page-studio/uploads/YYYYMMDD/<filename>`
- 上传成功后直接返回访问链接
- 如果没有发布配置，则返回本地 `file://` 链接

## 脚本入口

- `scripts/create-task.mjs`
- `scripts/query-task.mjs`
- `scripts/delete-task.mjs`
- `scripts/regenerate-task.mjs`
- `scripts/publish-to-cos.mjs`
- `scripts/upload-file.mjs`
