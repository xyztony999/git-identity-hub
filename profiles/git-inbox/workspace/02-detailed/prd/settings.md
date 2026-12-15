# 模块 PRD：settings（身份与偏好）

| 属性 | 值 |
|------|-----|
| 版本 | v1.0 |
| 状态 | 稳定 |
| 最后更新 | 2026-12-15 |

## 1. 目标

邮箱主人配置 Git 身份、外观、验证转发、举报收件人与浏览器推送；配置变更不改动 Email Routing 收信地址。

## 2. 场景

| 场景 | 期望 |
|------|------|
| 改 user.name / user.email | 保存到身份表；后续展示与举报 From 使用新值 |
| 选外观 | 立即影响 UI 主题偏好 |
| 选验证转发 / 举报收件人 | 只能选自已验证 destination；可清空 |
| 开推送 | 浏览器授权后登记订阅；新来信收到分类+主题 |

## 3. 领域模型

| 对象 | 类型 | 说明 |
|------|------|------|
| Identity | 聚合根 | 单例（id=1） |
| ThemePreference | 值对象 | light/dark/system |
| ForwardTarget | 值对象 | 可选邮箱 |
| ReportTarget | 值对象 | 可选邮箱 |
| PushSubscription | 实体 | 浏览器端点 |

## 4. 规则

- destination 列表来自账号 Email Routing Addresses（只读）
- 公开身份邮箱不可选为转发/举报目标
- VAPID 私钥仅存 Worker secret

## 更新记录

| 版本 | 日期 | 更新说明 |
|------|------|---------|
| v1.0 | 2026-12-15 | 初始 |
