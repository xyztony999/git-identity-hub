<!-- kb-generated: 2026-12-15 | sources: 2 | assumptions: 0 | open: 0 -->

# 设计决策（ADR）

| 编号 | 决策 | 影响 |
|------|------|------|
| ADR-01 | 托管在 Cloudflare Workers；Email Routing 进 Worker，不改既有 MX/其它转发规则 | 入库与转发均在 Worker 内完成 |
| ADR-02 | 公开 git 身份与真实个人邮箱分离；出站只发到已验证 destination | 设置页地址选择、举报/验证转发约束 |
| ADR-03 | 来源分类：github / gitee / npm / verify / other（及不可信）；npm 与 GitHub/Gitee 同类筛选 | 列表筛、品牌色、自动垃圾白名单 |
| ADR-04 | 垃圾：手动 + 入库自动启发式；举报 ≠ 仅标垃圾，可选 forward | 垃圾 API 与举报 API 分离 |
| ADR-05 | 永久删除与标垃圾分离；删前确认，删 D1+原始邮件 | DELETE 消息接口；详情确认框 |
| ADR-06 | UI 使用 Material UI；详情不展示跟踪链接列表；认证用状态芯片 | 前端组件与详情布局 |
| ADR-07 | 新来信用 Web Push（分类+主题，不写信封地址） | VAPID 密钥、订阅 API |
| ADR-08 | 公开仓库不提交真实 wrangler.jsonc；Builds 用 `WRANGLER_*` + prepare-wrangler；Actions 只测 | 部署与密钥管理 |
| ADR-09 | 分类品牌色：GitHub 近黑、Gitee `#C71D23`、npm `#CB3837`；其它中性 | SourceChip 在列表与详情 |
| ADR-10 | HTTP 保持现网 `/api/...`、`/push/...`、`/m/...`，不改为引擎企业三级路径 `/domain/resource/action` | 已上线同站契约；单 Worker 台账；豁免仅限本 profile；不改线上路由 |
