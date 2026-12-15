# API 设计：settings

| 属性 | 值 |
|------|-----|
| 版本 | v1.0 |
| 状态 | 稳定 |
| 最后更新 | 2026-12-15 |

## 1. 接口清单

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/bootstrap` | 会话启动数据 |
| GET | `/api/destinations` | 已验证 destination |
| POST | `/api/settings` | 按 intent 保存 |
| POST | `/push/subscribe` | 登记推送 |
| POST | `/push/unsubscribe` | 取消推送 |

## 2. GET `/api/bootstrap`

**响应 200**

| 字段 | 说明 |
|------|------|
| user | Access 用户信息（部署侧） |
| identity | user_name、user_email、gpg_fingerprint、github_verified、gitee_verified |
| theme | light\|dark\|system |
| forwardTo / reportTo | 字符串或 null |
| pushPublicKey | VAPID 公钥或 null |

## 3. GET `/api/destinations`

**响应 200**：`{ destinations: string[], message: string|null }`  
`message` 非空表示无法读取地址时的说明。

## 4. POST `/api/settings`

按 `intent` 分支：

| intent | 主要字段 | 成功 message |
|--------|---------|--------------|
| identity | user_name, user_email | 身份已保存。 |
| theme | theme | 外观已保存。 |
| forward | forward_to（空=清除） | 已停止或已设置转发 |
| report | report_to（空=清除） | 已停止或已设置举报收件人 |

校验：邮箱格式；不得使用公开身份邮箱作为 forward/report；destination 须在已验证列表中（保存时校验）。

## 5. Push

| 路径 | 体 | 说明 |
|------|----|------|
| `/push/subscribe` | PushSubscription JSON | 登记 |
| `/push/unsubscribe` | 端点信息 | 移除 |

## 6. 变更摘要

| 版本 | 日期 | 变更 |
|------|------|------|
| v1.0 | 2026-12-15 | 文档化现网设置与推送 API |
