# 合同避坑指南 - 项目描述与技术架构

## 1. 项目概述

**项目名称**：合同避坑指南
**项目类型**：微信小程序
**一句话介绍**：上传合同文件（PDF/Word/图片），AI 自动分析其中的不公平条款，并给出避坑建议和谈判话术。

**核心场景**：
- 租房合同分析
- 劳动合同/兼职协议分析
- 二手交易/合作协议分析

**特色功能**：
- AI 扮演「老油条法务」，风格直白犀利带幽默
- 支持 PDF、Word、图片（OCR）多种格式
- RAG 知识库增强，基于合同条款向量检索
- 管理后台支持条款审核与管理

---

## 2. 技术架构图

```
┌─────────────────────────────────────────────────────────────┐
│                        微信小程序端                           │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐  │
│  │  首页     │  │ 上传页    │  │ 报告页    │  │ 管理页    │  │
│  │ pages/   │  │ pages/   │  │ pages/   │  │ pages/   │  │
│  │ index    │  │ upload   │  │ report   │  │ admin    │  │
│  └────┬─────┘  └────┬─────┘  └────┬─────┘  └────┬─────┘  │
│       │              │              │              │        │
│       └──────────────┴──────────────┴──────────────┘        │
│                              │                              │
│                    ┌─────────▼─────────┐                    │
│                    │  services/        │                    │
│                    │  ai-client       │                    │
│                    │  clauseClient    │                    │
│                    │  upload          │                    │
│                    └─────────┬─────────┘                    │
└──────────────────────────────│──────────────────────────────┘
                               │ wx.cloud.callFunction
┌──────────────────────────────▼──────────────────────────────┐
│                      微信云开发                              │
│  ┌─────────────────────────────────────────────────────┐    │
│  │                   云函数层                            │    │
│  │  ┌───────────────┐  ┌───────────────┐             │    │
│  │  │ contractAudit │  │ clauseAdmin    │             │    │
│  │  │ 合同分析主函数 │  │ 条款管理函数   │             │    │
│  │  └───────┬───────┘  └───────┬───────┘             │    │
│  │          │                  │                      │    │
│  │  ┌───────▼───────┐  ┌───────▼───────┐             │    │
│  │  │ clauseIndex   │  │ ocrRecognize  │             │    │
│  │  │ 向量索引构建   │  │ OCR文字识别   │             │    │
│  │  └───────────────┘  └───────────────┘             │    │
│  └─────────────────────────────────────────────────────┘    │
│  ┌─────────────────────────────────────────────────────┐    │
│  │                   数据库集合                          │    │
│  │  contract_clauses (已入库条款)                       │    │
│  │  clause_candidates (待审候选条款)                    │    │
│  └─────────────────────────────────────────────────────┘    │
│  ┌─────────────────────────────────────────────────────┐    │
│  │                   云存储                             │    │
│  │  contracts/ (用户上传的合同文件)                    │    │
│  └─────────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────────┘
                               │
                    ┌──────────┴──────────┐
                    │                       │
          ┌─────────▼─────────┐  ┌────────▼────────┐
          │   MiniMax AI        │  │  Zilliz Cloud  │
          │   M2-her 模型       │  │  Milvus 向量库  │
          │   Embedding 接口    │  │  (向量检索)     │
          └─────────────────────┘  └────────────────┘
```

---

## 3. 系统模块说明

### 3.1 小程序端（miniprogram/）

| 模块 | 文件 | 说明 |
|------|------|------|
| 首页 | `pages/index/` | 场景选择入口 |
| 上传页 | `pages/upload/` | 文件上传、场景选择、分析触发 |
| 报告页 | `pages/report/` | 展示 AI 分析结果 |
| 管理页 | `pages/admin/` | 条款审核、录入、管理 |
| 服务层 | `services/` | API 调用封装（ai-client, clauseClient, upload） |
| 组件 | `components/` | 可复用 UI 组件（analysis-card, risk-badge, copy-button） |
| 工具 | `utils/constant.js` | 场景定义等常量 |

### 3.2 云函数（cloudfunctions/）

| 云函数 | 说明 |
|--------|------|
| `contractAudit` | **核心云函数**：文件解析 → 文本安全检查 → RAG 检索 → AI 分析 → 结果安全检查 → 自动入库 |
| `ocrRecognize` | 调用微信 OCR API 识别图片文字 |
| `clauseAdmin` | 条款管理：增删改审 |
| `clauseIndex` | 向量索引构建：从数据库读取条款 → 生成 Embedding → 写入 Milvus |

---

## 4. 核心流程

### 4.1 合同分析主流程

```
用户上传文件
    ↓
contractAudit 云函数
    ↓
1. 下载文件到云存储
    ↓
2. 文件类型判断
    ├── PDF → 正则解析文本
    ├── Word → adm-zip 解析 docx
    └── 图片 → OCR 识别文字
    ↓
3. 文本安全检查（msgSecCheck）
    ↓
4. RAG 检索（可选）
    ├── 生成向量（MiniMax Embedding）
    └── Milvus ANN 检索 Top-3 相似条款
    ↓
5. 构建 Prompt（注入 RAG 上下文）
    ↓
6. 调用 MiniMax M2-her 生成分析
    ↓
7. AI 结果安全检查
    ↓
8. 自动存入 clause_candidates（待审库）
    ↓
返回分析结果给前端
```

### 4.2 条款管理流程

```
管理后台录入条款 / AI 分析自动积累
    ↓
clause_candidates 集合（status=0 待审）
    ↓
管理员审核
    ├── 通过 → 写入 contract_clauses（status=1）
    │            同时需要运行 clauseIndex 构建向量索引
    └── 拒绝 → 更新 status=2
```

### 4.3 RAG 知识积累流程

```
contract_clauses 有新条款
    ↓
运行 clauseIndex 云函数
    ↓
读取所有 status=1 的条款
    ↓
调用 MiniMax Embedding 生成向量
    ↓
批量写入 Zilliz Cloud Milvus
    ↓
下次 contractAudit 分析时
    └── RAG 自动召回相似条款作为参考
```

---

## 5. 数据模型

### 5.1 云开发数据库集合

**contract_clauses（已入库条款）**

| 字段 | 类型 | 说明 |
|------|------|------|
| `_id` | string | 文档 ID |
| `clause_text` | string | 条款原文 |
| `clause_type` | string | rental/employment/xianyu |
| `risk_level` | string | high/medium/low |
| `analysis` | string | AI 分析文本 |
| `suggestions` | string | 避坑建议 |
| `counter_speech` | string | 反驳话术 |
| `status` | int | 1=已入库 |
| `created_at` | datetime | 创建时间 |

**clause_candidates（待审候选条款）**

| 字段 | 类型 | 说明 |
|------|------|------|
| `_id` | string | 文档 ID |
| `clause_text` | string | 条款原文 |
| `clause_type` | string | rental/employment/xianyu |
| `risk_level` | string | high/medium/low |
| `analysis` | string | AI 分析文本 |
| `suggestions` | string | 避坑建议 |
| `counter_speech` | string | 反驳话术 |
| `status` | int | 0=待审, 1=已通过, 2=已拒绝 |
| `created_at` | datetime | 创建时间 |

### 5.2 Milvus 向量库

**Collection: contract_clauses**

| 字段 | 类型 | 说明 |
|------|------|------|
| `id` | int64 | 主键（自增） |
| `clause_text` | varchar(1024) | 条款原文 |
| `clause_type` | varchar(32) | 条款类型 |
| `risk_level` | varchar(16) | 风险等级 |
| `analysis` | varchar(2048) | 分析文本 |
| `suggestions` | varchar(2048) | 避坑建议 |
| `counter_speech` | varchar(2048) | 反驳话术 |
| `vector` | float_vector(1536) | 条款文本向量 |

**索引配置**：HNSW / COSINE

---

## 6. API 与第三方服务

### 6.1 微信云开发 API

| 功能 | API |
|------|-----|
| 文件下载 | `cloud.downloadFile()` |
| 文本安全检查 | `cloud.openapi.security.msgSecCheck()` |
| 图片 OCR | `cloud.openapi.ocr.printedText()` |
| 数据库 | `cloud.database()` |

### 6.2 MiniMax AI

| 功能 | 端点 |
|------|------|
| 对话生成 | `POST https://api.minimax.chat/v1/chat/completions` |
| 文本向量 | `POST https://api.minimax.chat/v1/embeddings?GroupId=${GROUP_ID}` |

**模型**：
- 对话：`M2-her`
- 向量：`embo-01`（1536 维）

### 6.3 Zilliz Cloud（Milvus Serverless）

| 功能 | 端点 |
|------|------|
| 向量插入 | `POST ${MILVUS_HOST}/v1/vector/insert` |
| 向量检索 | `POST ${MILVUS_HOST}/v1/vector/search` |

---

## 7. 目录结构

```
contractavoidanceguide/
├── cloudfunctions/
│   ├── clauseAdmin/           # 条款管理云函数
│   │   ├── index.js
│   │   ├── adminClient.js     # 管理逻辑
│   │   ├── config.json
│   │   └── package.json
│   ├── clauseIndex/           # 向量索引构建
│   │   ├── index.js
│   │   ├── config.json
│   │   └── package.json
│   ├── contractAudit/         # 合同分析核心云函数
│   │   ├── index.js
│   │   ├── security.js        # 安全检查模块
│   │   ├── config.json
│   │   └── package.json
│   └── ocrRecognize/          # OCR 文字识别
│       ├── index.js
│       ├── config.json
│       └── package.json
├── miniprogram/
│   ├── app.js
│   ├── app.json
│   ├── app.wxss
│   ├── components/            # 复用组件
│   │   ├── analysis-card/
│   │   ├── copy-button/
│   │   └── risk-badge/
│   ├── pages/
│   │   ├── admin/            # 管理后台
│   │   ├── index/            # 首页
│   │   ├── report/          # 报告页
│   │   └── upload/          # 上传页
│   ├── services/            # API 调用封装
│   │   ├── ai-client.js
│   │   ├── clauseClient.js
│   │   └── upload.js
│   └── utils/
│       └── constant.js
├── docs/
│   ├── PROJECT_DESCRIPTION.md  # 本文档
│   └── superpowers/           # 设计文档
│       ├── specs/
│       └── plans/
├── project.config.json
└── project.private.config.json
```

---

## 8. 环境变量配置

云函数需要在微信云开发控制台配置以下环境变量：

| 云函数 | 变量名 | 说明 |
|--------|--------|------|
| contractAudit | `MINIMAX_API_KEY` | MiniMax API 密钥 |
| contractAudit | `MINIMAX_GROUP_ID` | MiniMax Group ID |
| contractAudit | `MILVUS_HOST` | Zilliz Cloud 集群地址 |
| contractAudit | `MILVUS_TOKEN` | Zilliz Cloud API Key |
| clauseIndex | `MINIMAX_API_KEY` | 同上 |
| clauseIndex | `MINIMAX_GROUP_ID` | 同上 |
| clauseIndex | `MILVUS_HOST` | 同上 |
| clauseIndex | `MILVUS_TOKEN` | 同上 |
| clauseAdmin | `ADMIN_TOKEN` | 管理后台访问令牌 |

---

## 9. 依赖说明

### 9.1 云函数依赖

| 包 | 用途 |
|----|------|
| `wx-server-sdk` | 微信云开发 SDK |
| `axios` | HTTP 请求（MiniMax、Milvus API 调用） |
| `adm-zip` | Word 文档解析 |

### 9.2 第三方服务

| 服务 | 用途 | 费用 |
|------|------|------|
| 微信云开发 | 云函数、数据库、存储 | 免费额度 |
| MiniMax AI | 对话生成、文本向量 | 按量计费 |
| Zilliz Cloud | 向量数据库 | 免费 500K vectors |

---

## 10. 安全与合规

- **文本安全**：所有合同文本和分析结果均通过微信 `msgSecCheck` 安全检查
- **AI 免责声明**：分析结果明确标注「不构成法律建议」
- **数据隔离**：用户上传的合同文件仅存储在用户自己的云存储中
- **管理权限**：`clauseAdmin` 云函数通过 `ADMIN_TOKEN` 校验管理权限
