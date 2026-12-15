# PageSpec：settings

| 属性 | 值 |
|------|-----|
| 版本 | v1.0 |
| 状态 | 稳定 |
| 最后更新 | 2026-12-15 |
| 路由 | `/settings` |
| UI | Material UI |

## 1. 页面结构

单页多区块（非卡片堆砌优先：分区标题 + 表单控件）：

1. Git 身份：`user.name`、`user.email` → intent=identity  
2. 外观：三选一 theme → intent=theme  
3. 验证转发：destination 下拉或清空 → intent=forward  
4. 举报收件人：destination 下拉或清空 → intent=report  
5. 浏览器通知：开关 → subscribe / unsubscribe  

## 2. 数据加载

- 进入设置或 App 启动：`GET /api/bootstrap`
- 打开转发/举报选择前：`GET /api/destinations`

## 3. 校验与文案

- destination 加载失败：展示接口返回的 `message`
- 保存成功：用接口 `message` 轻提示
- 不引导用户点击钓鱼链接

## 4. 与 inbox 的关系

- 验证转发影响入库行为
- 举报收件人影响详情「举报」
- 主题影响 SourceChip 对比呈现
- 推送影响新信通知

## 更新记录

| 版本 | 日期 | 更新说明 |
|------|------|---------|
| v1.0 | 2026-12-15 | 初始 |
