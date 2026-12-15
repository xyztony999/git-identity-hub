<!-- kb-generated: 2026-12-15 | sources: 2 | assumptions: 0 | open: 0 -->

# 业务概念

## 对象表

| 对象 | 英文 | 定义 |
|------|------|------|
| 邮件消息 | Message | 经公开 git 邮箱进入系统的一封信；含主题、来源分类、认证结果、正文预览、已读与垃圾标记 |
| 原始邮件 | RawMail | 消息对应的完整 RFC822 原始字节，与消息一一对应存储 |
| Git 身份 | Identity | 统一的 `user.name` / `user.email`（及可选 GPG 指纹、平台验证标记），用于提交身份展示与配置默认值 |
| 收件箱视图 | InboxView | 非垃圾邮件列表，可按来源筛选 |
| 垃圾箱视图 | JunkView | 已标垃圾的邮件列表 |
| 外观主题 | Theme | 浅色 / 暗色 / 跟随系统 |
| 验证转发目标 | VerifyForwardTarget | 已验证 destination，仅用于「验证」类来信的可选转发 |
| 举报收件人 | ReportRecipient | 已验证 destination；举报时用于外送原信；未选则只留垃圾箱 |
| 推送订阅 | PushSubscription | 浏览器 Web Push 订阅，用于新来信通知 |
| 已验证 Destination | VerifiedDestination | 账号内 Cloudflare Email Routing 已验证的出站地址 |

## 单据状态机

| 对象 | 状态 | 流转 | 触发 |
|------|------|------|------|
| Message | 未读 | → 已读 | 打开详情 |
| Message | 正常 | → 垃圾 | 手动标垃圾 / 入库自动识别 / 举报 |
| Message | 垃圾 | → 正常 | 取消垃圾标记 |
| Message | 任意 | → 已删除 | 用户确认后永久删除（记录与原始邮件一并移除） |
| Message.source | github / gitee / npm / verify / other / untrusted | 入库时由认证与域名分类写入 | DMARC/DKIM + 已知域；不可用户改写 |

## 角色表

| 角色 | 职责 | 操作对象 |
|------|------|---------|
| 邮箱主人 | 唯一使用者：浏览、筛选、读信、标垃圾、举报、删除、改身份与设置、开关推送 | Message、Identity、Theme、转发/举报目标、PushSubscription |

## 业务规则（摘要）

1. 来源分类优先信 Cloudflare DMARC/DKIM，不单靠信封 From。
2. GitHub / Gitee / npm 已知通知与验证信不自动标垃圾；自动垃圾仅在本地启发式命中时入库标垃圾。
3. 自动垃圾命中时不发浏览器通知。
4. 举报先标垃圾；有举报收件人则 forward 原信，否则只留垃圾箱并说明未外送。
5. 公开 git 邮箱不能当转发或举报地址。
6. 删除必须确认，且同时删除 D1 记录与原始邮件；不得误做成仅标垃圾。
7. 列表/详情：GitHub 近黑、Gitee `#C71D23`、npm `#CB3837`；验证与其它中性色；浅色/暗色均需可读。
8. 改身份设置不改 Email Routing 收信地址。
