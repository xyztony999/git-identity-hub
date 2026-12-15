---
pipeline:
  - id: architecture
    title: 架构设计（D1）
    path: 00-architecture
    status: complete
  - id: prd
    title: PRD / 领域模型（D2）
    path: 02-detailed/prd
    status: complete
    depends_on: architecture
  - id: api
    title: API 设计（D3）
    path: 02-detailed/api
    status: complete
    depends_on: prd
  - id: interaction
    title: 交互设计（D4）
    path: 02-detailed/interaction
    status: complete
    depends_on: api
  - id: reports
    title: 门控与报告
    path: 05-reports
    status: partial

reference:
  - title: 业务枚举池
    path: 01-solution/common-spec/04-business-enum.md
  - title: 公共枚举
    path: 01-solution/common-spec/03-common-enums.md
  - title: 选择服务池
    path: 01-solution/common-spec/05-select-service-pool.md

modules:
  - name: inbox
    domain: core
    stages:
      requirement: { status: complete, note: "D1-D2 v1.0 2026-12-15" }
      api: { status: complete, note: "D3 v1.0" }
      interaction: { status: complete, note: "D4 v1.0" }
      backend: { status: complete, note: "已上线 Worker；本轮只补设计文档" }
      frontend: { status: complete, note: "已上线 MUI SPA；本轮只补设计文档" }
      validation: { status: partial, note: "Gate1 WARN 已记录；未跑 Gate2" }
    gates:
      gate1: { status: pass, note: "WARN G1-03/G1-08；见 05-reports/gate1-inbox-2026-12-15.md" }
      gate2: { status: todo }
  - name: settings
    domain: supporting
    stages:
      requirement: { status: complete, note: "D1-D2 v1.0" }
      api: { status: complete, note: "D3 v1.0" }
      interaction: { status: complete, note: "D4 v1.0" }
      backend: { status: complete, note: "已上线" }
      frontend: { status: complete, note: "已上线" }
      validation: { status: partial, note: "Gate1 WARN 已记录；未跑 Gate2" }
    gates:
      gate1: { status: pass, note: "WARN G1-03/G1-08；见 05-reports/gate1-inbox-2026-12-15.md" }
      gate2: { status: todo }
---
