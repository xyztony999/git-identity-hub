# API 设计：inbox

| 属性 | 值 |
|------|-----|
| 版本 | v1.1 |
| 状态 | 稳定 |
| 最后更新 | 2026-12-15 |
| 功能类型 | 台账/工具类（个人收件箱，非审批单据） |
| 路径风格 | 现网保持 `/api/...` 与 `/m/...`（见 §0；不改为企业三级路径） |

## 0. 路径约定（G1-08）

**结论**：本产品**保持**现网路径，**不**改成 `/domain/resource/action`，也**不**改线上路由。

| 现网路径 | 用途 |
|---------|------|
| `GET /api/messages` | 列表 |
| `GET /api/messages/:id` | 详情 |
| `DELETE /api/messages/:id` | 永久删除 |
| `POST /api/messages/:id/spam` | 标/取消垃圾 |
| `POST /api/messages/:id/report` | 举报 |
| `GET /m/:id/raw` | 原始邮件 |

**原因**：与 settings API 相同——已上线同站契约、单 Worker 台账形态、豁免仅限本业务 profile。详见 `api/settings.md` §0 与 ADR-10。

## 1. 概述

Worker `fetch` 提供 JSON API；`email` handler 负责入库（无 HTTP 路径）。鉴权由 Cloudflare Access 保护站点（API 同站 cookie/会话）。

## 2. 领域对象与存储映射

### 2.1 Message（聚合根）

| 字段 | 类型 | 说明 |
|------|------|------|
| id | string | UUID，主键 |
| message_id | string? | 原信 Message-ID |
| received_at | number | epoch ms |
| envelope_from | string? | 信封发件人 |
| header_from | string? | 头 From |
| rcpt_to | string? | 收件人 |
| source | MailSource | 分类 |
| auth_dmarc / auth_dkim | string? | 认证 |
| subject | string? | 主题 |
| github_reason | string? | 分类附加原因 |
| text_preview / html | string? | 正文（详情） |
| links | string[] | 解析出的链接（API 可返回；UI 不展示列表） |
| read | 0\|1 | 已读 |
| spam | 0\|1 | 垃圾 |
| has_raw | boolean | 是否有原始邮件（由 r2_key 推导） |
| r2_key | string? | 内部存储键，不对外列表暴露 |

### 2.2 枚举

见 `workspace/01-solution/common-spec/04-business-enum.md`（MailSource、AuthResult、SpamFlag、ReadFlag）。

### 2.3 状态机

| 状态 | 允许动作 |
|------|---------|
| 正常+未读/已读 | 打开（→已读）、标垃圾、举报、删除 |
| 垃圾 | 取消垃圾、删除、查看详情 |
| 已删除 | 无（404） |

## 3. 接口清单

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/messages` | 列表 |
| GET | `/api/messages/:id` | 详情（副作用：已读） |
| DELETE | `/api/messages/:id` | 永久删除 |
| POST | `/api/messages/:id/spam` | 标/取消垃圾 |
| POST | `/api/messages/:id/report` | 举报 |
| GET | `/m/:id/raw` | 原始邮件下载 |
| — | `email()` | 入库（系统） |

## 4. 接口详情

### 4.1 GET `/api/messages`

**查询参数**

| 参数 | 必填 | 说明 |
|------|------|------|
| source | 否 | MailSource；非法则忽略 |
| mailbox | 否 | `junk` 表示垃圾箱；兼容 `spam=1` |

**响应 200**

```json
{
  "messages": [ { "id": "...", "subject": "...", "source": "github", "read": 0, "spam": 0, "has_raw": true, "received_at": 0, "auth_dmarc": "pass", "auth_dkim": "pass", "header_from": "...", "envelope_from": "...", "rcpt_to": "...", "github_reason": null } ],
  "mailbox": "inbox"
}
```

### 4.2 GET `/api/messages/:id`

**响应 200**：完整 Message（含 text_preview、html、links）；并 `read=1`。

**错误**

| 码 | 条件 | message 语义 |
|----|------|-------------|
| 404 | 不存在 | 找不到这封信 |

### 4.3 DELETE `/api/messages/:id`

**行为**：若有原始邮件则删除 MAIL 对象；再 `DELETE FROM messages`。

**响应 200**

```json
{ "message": "已删除这封信。", "deleted": true }
```

**错误**：404 找不到。

**注意**：不得实现为仅 `spam=1`。

### 4.4 POST `/api/messages/:id/spam`

**请求体**：`{ "spam": true|false|1|0|"1"|"0" }`

**响应 200**：`message` + `message_row`（详情形状）。

**错误**：400 未标明方向；404 不存在。

### 4.5 POST `/api/messages/:id/report`

**请求体**：无（或忽略）。

**行为**：`spam=1`；若配置举报收件人且可发送则外送原信。

**响应 200**：`message`、`forwarded`、`message_row`。

### 4.6 GET `/m/:id/raw`

**响应**：`message/rfc822` 附件；404 无记录或无原始件。

### 4.7 入库 `email()`（非 HTTP）

输入：ForwardableEmailMessage + raw bytes。  
输出：副作用写入 D1/MAIL；可选 forward、push。  
幂等：同 message_id+rcpt_to 跳过。

## 5. 错误约定

- JSON：`{ "message": "用户可读说明" }`
- 文案直白，避免系统腔（对齐 ER-04）

## 6. 变更摘要

| 版本 | 日期 | 变更 |
|------|------|------|
| v1.0 | 2026-12-15 | 文档化现网 API；明确 DELETE 永久删除与 spam 分离 |
| v1.1 | 2026-12-15 | §0 固定现网 `/api/...` 路径，明确不改为企业三级路径（G1-08） |
