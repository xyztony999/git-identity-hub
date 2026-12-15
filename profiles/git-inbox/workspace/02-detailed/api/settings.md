# API 设计：settings

| 属性 | 值 |
|------|-----|
| 版本 | v1.1 |
| 状态 | 稳定 |
| 最后更新 | 2026-12-15 |
| 路径风格 | 现网保持 `/api/...` 与 `/push/...`（见 §0；不改为企业三级路径） |

## 0. 路径约定（G1-08）

**结论**：本产品**保持**现网路径，**不**改成 `/domain/resource/action` 企业三级路径，也**不**因此改线上路由或客户端调用。

| 现网路径 | 用途 |
|---------|------|
| `GET /api/bootstrap` | 会话启动 |
| `GET /api/destinations` | 已验证 destination |
| `POST /api/settings` | 按 intent 保存设置 |
| `POST /push/subscribe` | 登记推送 |
| `POST /push/unsubscribe` | 取消推送 |

**原因**：

1. Worker 个人收件箱已上线，前后端与 Access 同站契约固定为 `/api/*`、`/push/*`；改路径会破坏现网而无业务收益。
2. 引擎企业规范面向多域微服务与统一 Result\<T\> 网关；本模块是单 Worker 台账/工具 API，资源少、无审批编排。
3. 豁免范围仅限本业务 profile（git-inbox）；不主张改引擎 G1-08 全局规则。

配套 ADR：`knowledge/design-decisions` ADR-10。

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

**错误**：本接口现网以 200 返回启动数据；鉴权失败由 Access 在到达 Worker 前处理（非本 JSON API 错误表范围）。

## 3. GET `/api/destinations`

**响应 200**：`{ destinations: string[], message: string|null }`  
`message` 非空表示无法完整读取地址时的说明（列表可能为空）；HTTP 仍为 200。

| code | HTTP | message（现网文案） | 条件 |
|------|------|---------------------|------|
| SET_DEST_NO_CRED | 200 | 还不能读取 Email Routing 里的地址。 | 缺 CF_API_TOKEN / CF_ACCOUNT_ID（经 `message` 字段返回） |
| SET_DEST_FETCH_FAIL | 200 | 没有读到已验证的转发地址。过一会儿再打开设置。 | Cloudflare API 非 OK（经 `message` 字段返回） |

说明：公开 git 身份邮箱会从 `destinations` 中剔除，不能被选为转发/举报目标（列表过滤，无单独 4xx）。

## 4. POST `/api/settings`

**请求体**：JSON；必填 `intent`。

### 4.1 intent 与成功响应

| intent | 主要字段 | HTTP | 成功 message |
|--------|---------|------|--------------|
| identity | user_name, user_email | 200 | 身份已保存。 |
| theme | theme | 200 | 外观已保存。 |
| forward | forward_to（空=清除） | 200 | 已停止转发验证信。 / 验证信会转到这个地址。 |
| report | report_to（空=清除） | 200 | 已取消举报收件人。举报只会标成垃圾，不会外送。 / 举报时会把原信转到这个地址。 |

成功体另含 `theme` / `forwardTo` / `reportTo`，以及 identity 意图下的 `identity` 对象。

### 4.2 错误响应与错误码表

**约定**：响应体为 `{ "message": "<用户可读说明>" }`。下表 `code` 为设计标识（便于门控与对照），**现网响应体不含 `code` 字段**；实现以 HTTP 状态 + `message` 为准。

| code | intent | HTTP | message（现网文案） | 条件 |
|------|--------|------|---------------------|------|
| SET_INTENT_UNKNOWN | （任意/缺失） | 400 | 没有这项设置。回到设置页再保存。 | intent 不是 identity/theme/forward/report |
| SET_ID_NAME_EMPTY | identity | 400 | 名称不能为空。 | user_name 空 |
| SET_ID_NAME_LONG | identity | 400 | 名称太长。请控制在 80 个字符以内。 | user_name > 80 |
| SET_ID_NAME_CHARS | identity | 400 | 名称里不要换行、引号或反斜杠。 | 非法字符 |
| SET_ID_EMAIL_FORMAT | identity | 400 | 邮箱格式不对。写成 name@example.com。 | 邮箱格式/长度不合法 |
| SET_ID_EMAIL_CHARS | identity | 400 | 邮箱里不要换行或引号。 | 邮箱含非法字符 |
| SET_THEME_INVALID | theme | 400 | 没有这个外观选项。重选后再保存。 | theme ∉ light\|dark\|system |
| SET_FORWARD_NOT_DEST | forward | 400 | 这个地址不在已验证的 destination 里。重新选择后再保存。 | forward_to 非空且不在已验证列表 |
| SET_FORWARD_DEST_UNAVAIL | forward | 503 | 还不能读取 Email Routing 里的地址。 / 没有读到已验证的转发地址。过一会儿再打开设置。 | 保存转发时无法读取 destination |
| SET_REPORT_NOT_DEST | report | 400 | 这个地址不在已验证的 destination 里。重新选择后再保存。 | report_to 非空且不在已验证列表 |
| SET_REPORT_DEST_UNAVAIL | report | 503 | （同 SET_FORWARD_DEST_UNAVAIL） | 保存举报收件人时无法读取 destination |

校验摘要：邮箱格式；转发/举报目标须为已验证 destination；公开身份邮箱不出现在可选列表中。

## 5. Push

| 路径 | 体 | 成功 | 说明 |
|------|----|------|------|
| `POST /push/subscribe` | PushSubscription JSON | 204 无正文 | 登记 |
| `POST /push/unsubscribe` | `{ endpoint }` | 204 无正文 | 移除 |

### 5.1 Push 错误表

| code | 路径 | HTTP | message / 正文（现网） | 条件 |
|------|------|------|------------------------|------|
| SET_PUSH_ORIGIN | subscribe / unsubscribe | 403 | 来源不对。从设置页再开启/关闭。 | Origin 非同站 |
| SET_PUSH_SUB_FORMAT | subscribe | 400 | 订阅格式不对。重新开启通知。 | 体无法解析为合法订阅 |
| SET_PUSH_ENDPOINT | unsubscribe | 400 | 没有这台订阅。 | endpoint 缺失或非 https |

说明：Push 接口现网部分错误返回 `text/plain` 而非 JSON `{message}`；上表按现状记录。

## 6. 错误约定（总则）

- JSON 设置类接口：`{ "message": "用户可读说明" }`
- 文案直白，避免系统腔（对齐 ER-04）
- 设计 `code` 仅文档标识，不要求现网响应增字段（本轮只改设计文档）

## 7. 变更摘要

| 版本 | 日期 | 变更 |
|------|------|------|
| v1.0 | 2026-12-15 | 文档化现网设置与推送 API |
| v1.1 | 2026-12-15 | 补全错误响应/错误码表（G1-03）；§0 固定现网路径豁免企业三级路径（G1-08） |
