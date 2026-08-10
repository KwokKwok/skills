# Skills

由[kwokKwok](https://github.com/KwokKwok)个人维护的 Skills 集合。

## 安装

### 安装单个 Skill

```bash
# 飞书多维表格任务管理（项目级）
npx skills add https://github.com/KwokKwok/skills --skill feishu-bitable-tasker

# 链接抓取器（推荐全局安装）
npx skills add https://github.com/KwokKwok/skills --skill link-fetcher -g

# 项目复盘（推荐全局安装）
npx skills add https://github.com/KwokKwok/skills --skill project-reviewer -g

# Markdown 页面生成与发布（附带文件上传能力，推荐全局安装）
npx skills add https://github.com/KwokKwok/skills --skill page-studio -g
```

### 安装全部 Skills

```bash
npx skills add https://github.com/KwokKwok/skills
```

## Skills 介绍

| Skill                                                      | 说明                                                                                     | 建议安装方式 |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------ |
| **[page-studio](skills/page-studio/)**                     | 基于 Markdown 内容生成并发布可访问页面，支持历史任务管理。附带单文件上传并获取链接的能力 | 全局         |
| **[feishu-bitable-tasker](skills/feishu-bitable-tasker/)** | 基于飞书知识库多维表格的任务管理。支持创建任务、自动生成关联文档、修改状态、查看统计     | 项目级       |
| **[link-fetcher](skills/link-fetcher/)**                   | 智能网页内容抓取，转 Markdown。支持 X/Twitter、微信公众号等平台，多策略自动降级          | 全局         |
| **[project-reviewer](skills/project-reviewer/)**           | 会话复盘，提炼决策/偏好/成果，写入 memory 系统实现跨会话上下文保留                       | 全局         |

## License

MIT
