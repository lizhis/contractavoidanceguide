# RAG + 向量数据库设计方案

**项目**：合同避坑指南小程序
**日期**：2026-04-16
**状态**：已批准

---

## 目标

为「合同避坑指南」接入 RAG（检索增强生成）能力，构建常见合同条款知识库，提升 AI 分析的准确性和一致性。

---

## 整体架构

```
用户上传合同
     ↓
contractAudit 云函数
     ↓
1. 文件解析 → 提取合同文本
     ↓
2. 文本分块（chunk）
     ↓
3. 调用 MiniMax Embedding → 生成向量
     ↓
4. Milvus Lite 语义检索 → 召回 Top-K 相似条款
     ↓
5. 将召回条款 + 分析结果注入 prompt
     ↓
6. 调用 MiniMax M2-her 分析
     ↓
7. 分析结果 → AI 自动入库（待审状态）
     ↓
8. 管理后台 → 人工复核 → 正式入库
```

---

## 组件清单

| 组件 | 说明 |
|------|------|
| `clause_knowledge_base` | Milvus collection，存条款向量 + 元数据 |
| `clause_admin` 云函数 | 管理端：CRUD + 审核状态管理 |
| `retrieveClauses` 逻辑 | 检索端：文本 → 向量 → Milvus 召回 |
| 条款管理页面 | 手动录入/复核/管理条款 |

---

## 数据模型

### Milvus Collection: `contract_clauses`

| 字段 | 类型 | 说明 |
|------|------|------|
| `id` | int64 | 主键，自增 |
| `clause_text` | varchar(1024) | 条款原文 |
| `clause_type` | varchar(32) | 条款类型：rental/employment/xianyu |
| `risk_level` | varchar(16) | high/medium/low |
| `analysis` | varchar(2048) | 分析文本 |
| `suggestions` | varchar(2048) | 避坑建议 |
| `counter_speech` | varchar(2048) | 反驳话术 |
| `status` | int | 0=待审核, 1=已入库, 2=已拒绝 |
| `created_at` | datetime | 创建时间 |

**索引**：HNSW / IVF_FLAT，度量类型 COSINE

### 云开发数据库 Collection: `clause_candidates`（待审候选库）

与 Milvus 结构一致，作为审核过渡层。

---

## 检索流程（contractAudit 改动）

```
1. 合同文本 → 按段落分块（每块 ≤ 500 字）
2. 取第一个 chunk → MiniMax Embedding → 768维向量
3. Milvus ANN 检索 Top-3 相似条款（status=1）
4. 拼接召回条款进 prompt：
   - system prompt 注入「参考以下相似条款及分析：...」
   - user prompt 末尾附上召回内容
5. 调用 MiniMax M2-her 生成分析
```

---

## 知识积累流程

```
AI 分析完成 → 提取「originalText」关键句
     ↓
判断是否为已知条款类型（rental/employment/xianyu）
     ↓
存入 clause_candidates（status=0）
     ↓
管理员在管理后台查看待审条款 → 确认/修改/拒绝
     ↓
通过后：
  - clause_candidates status=1
  - 同时写入 Milvus collection
```

---

## MiniMax Embedding 集成

**端点**：`POST https://api.minimaxi.com/v1/text/embeddings`

**请求**：
```json
{
  "model": "embo-01",
  "texts": ["条款文本"]
}
```

**响应**：
```json
{
  "model": "embo-01",
  "data": [{
    "embedding": [0.123, ...],
    "text_index": 0
  }]
}
```

---

## 新增云函数

### 1. `clauseAdmin` — 管理端

**功能**：
- `addClause` — 手动录入条款（直接入库，status=1）
- `reviewClause` — 审核通过/拒绝候选条款
- `listClauses` — 分页列出条款（支持按 type/status 筛选）
- `deleteClause` — 删除条款

**权限**：需管理员 token 校验

### 2. `clauseIndex` — 索引构建（一次性）

**功能**：
- 从云开发数据库 clause_candidates（status=1）批量读取
- 调用 MiniMax Embedding 生成向量
- 批量写入 Milvus

---

## 改动点汇总

### 需改动的文件

| 文件 | 改动内容 |
|------|----------|
| `cloudfunctions/contractAudit/index.js` | 集成 Milvus 检索 + Embedding 调用 |
| `cloudfunctions/clauseAdmin/index.js` | 新增云函数 |
| `cloudfunctions/clauseAdmin/config.json` | 新增配置 |
| `cloudfunctions/clauseAdmin/package.json` | 新增依赖（pymilvus） |
| `cloudfunctions/clauseIndex/index.js` | 新增索引构建脚本 |
| `miniprogram/pages/admin/admin.js` | 新增管理页面（条款录入/审核） |
| `miniprogram/pages/admin/admin.wxml` | 新增管理页面 |
| `miniprogram/pages/admin/admin.wxss` | 新增管理页面 |

### 新增依赖

- `pymilvus`（Milvus Python SDK）
- `minimaxi`（MiniMax Python SDK，用于 Embedding）

---

## 环境说明

- **Milvus Lite**：嵌入 Python 直接运行，无需单独部署服务
- **Embedding 模型**：MiniMax embo-01，768维
- **向量库规模预估**：500-2000 条条款，轻量级，Milvus Lite 完全够用

---

## 安全与合规

- 管理后台需管理员身份验证（简单 token 校验即可）
- RAG 召回结果作为参考，AI 最终分析仍由 MiniMax 生成
- 免责声明：分析结果不构成法律建议
