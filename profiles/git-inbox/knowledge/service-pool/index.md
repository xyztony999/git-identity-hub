<!-- kb-generated: 2026-12-15 | sources: 2 | assumptions: 0 | open: 0 -->

# 服务池

| 标识 | 路径/能力 | 域 | 返回结构 |
|------|----------|----|---------|
| bootstrap | `GET /api/bootstrap` | 会话初始化 | 用户、身份、主题、转发/举报目标、推送公钥 |
| message-list | `GET /api/messages` | 收件 | 消息摘要列表；`source`、`mailbox=junk` 筛选 |
| message-detail | `GET /api/messages/:id` | 收件 | 消息详情；打开后标记已读 |
| message-delete | `DELETE /api/messages/:id` | 收件 | 永久删除 D1+原始邮件 |
| message-spam | `POST /api/messages/:id/spam` | 垃圾 | 设置/取消垃圾标记 |
| message-report | `POST /api/messages/:id/report` | 垃圾 | 标垃圾并可选外送原信 |
| destinations | `GET /api/destinations` | 设置 | 已验证 destination 列表 |
| settings-save | `POST /api/settings` | 设置 | 保存主题、身份、转发/举报目标 |
| raw-mail | `GET /m/:id/raw` | 收件 | RFC822 附件下载 |
| push-subscribe | `POST /push/subscribe` | 通知 | 登记浏览器推送 |
| push-unsubscribe | `POST /push/unsubscribe` | 通知 | 取消推送 |
| email-ingest | Worker `email()` | 入库 | 分类、可选自动垃圾、存 MAIL+D1、可选验证转发与推送 |
