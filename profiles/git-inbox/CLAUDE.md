# Git 身份与收件箱 — 业务知识注入

> 激活后由根 `CLAUDE.md` Profile 绑定区 `@import`。设计/修复阶段先读本节再读分节知识。

## 产品一句话

个人用的 Cloudflare Workers Git 集中收件与身份服务：公开 git 邮箱进 Worker，区分 GitHub / Gitee / npm / 验证 / 其它，管理统一 `user.name` / `user.email`，不把真实个人邮箱写进公开提交。

## 知识分节

- 业务概念：@knowledge/business-concepts/index.md
- 设计决策：@knowledge/design-decisions/index.md
- 服务池：@knowledge/service-pool/index.md
- 架构选型：@knowledge/architecture-choices/index.md

## 硬约束（执行时必须遵守）

- 不改动已有 Email Routing / MX；只使用已配置的公开收信地址规则
- 公开 git 不得写入真实 `wrangler.jsonc`、API token、真实个人邮箱/姓名/Access 说明
- 部署走 Workers Builds（`npm run deploy`）；GitHub Actions 只跑测试
- 界面用 Material UI；分类色：GitHub 近黑、Gitee `#C71D23`、npm `#CB3837`；验证/其它中性
- 删除是永久删除（D1 记录 + 原始邮件），不是标垃圾；删前确认
