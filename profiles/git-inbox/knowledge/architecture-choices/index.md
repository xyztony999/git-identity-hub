<!-- kb-generated: 2026-12-15 | sources: 2 | assumptions: 0 | open: 0 -->

# 架构选型

## 领域划分

| 领域 | 说明 | 模块候选 |
|------|------|---------|
| 收件与分类 | 入库、来源分类、列表/详情、已读 | inbox |
| 垃圾与安全 | 自动/手动垃圾、举报、永久删除 | inbox（同模块内子能力） |
| 身份与设置 | Git 身份、主题、转发/举报目标、destination | settings |
| 浏览器通知 | Web Push 订阅与新信通知 | settings / inbox 横切 |

## 技术栈版本

| 层 | 选型 | 备注 |
|----|------|------|
| 运行时 | Cloudflare Workers（email + fetch） | 自定义域 + Access |
| 存储 | D1（索引）+ KV（CONFIG / MAIL） | 原始邮件在 MAIL KV |
| 前端 | React + Vite + Material UI | 栈 profile：`react-vite-web` |
| 邮件解析 | PostalMime | Worker 内 |
| 部署 | Workers Builds，`npm run deploy` | 测试在 GitHub Actions |
| 出站邮件 | Worker `send_email` / `message.forward` | 仅已验证 destination |
