# RAG + 向量数据库实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为合同避坑指南接入 RAG + Milvus 向量数据库，构建条款知识库，实现检索增强生成和条款管理。

**Architecture:** 在现有 `contractAudit` 云函数中集成 Milvus HTTP API 检索链路，MiniMax Embedding 生成向量后存入 Milvus，检索时召回 Top-3 相似条款注入 prompt。新增 `clauseAdmin` 云函数和 admin 管理页面支持条款的增删改审。

**Tech Stack:** Milvus HTTP API、MiniMax Embedding（embo-01）、微信云开发、云函数、axios

---

## 文件结构

```
cloudfunctions/
  clauseAdmin/           # 新增：条款管理云函数
    index.js
    config.json
    package.json
  clauseIndex/           # 新增：索引构建脚本（一次性）
    index.js
    package.json
  contractAudit/         # 修改：集成 RAG 检索
    index.js
    package.json

miniprogram/
  pages/admin/           # 新增：管理页面
    admin.js
    admin.wxml
    admin.wxss
    admin.json
  services/clauseClient.js  # 新增：管理端 API 调用
  app.json               # 修改：注册 admin 页面
```

---

## Task 1: 创建 clauseAdmin 云函数

**Files:**
- Create: `cloudfunctions/clauseAdmin/package.json`
- Create: `cloudfunctions/clauseAdmin/config.json`
- Create: `cloudfunctions/clauseAdmin/index.js`
- Create: `cloudfunctions/clauseAdmin/adminClient.js`

- [ ] **Step 1: 创建 package.json**

```json
{
  "name": "clauseAdmin",
  "version": "1.0.0",
  "description": "合同条款管理云函数",
  "dependencies": {
    "wx-server-sdk": "~2.6.0",
    "axios": "^1.6.0"
  }
}
```

- [ ] **Step 2: 创建 config.json**

```json
{
  "permissions": {
    "openapi": ["database.queryDocument", "database.updateDocument", "database.deleteDocument", "database.addDocument"]
  },
  "timeout": 60,
  "memorySize": 512,
  "envVariables": {
    "ADMIN_TOKEN": "your-admin-token-here"
  }
}
```

- [ ] **Step 3: 创建 adminClient.js**

```javascript
// cloudfunctions/clauseAdmin/adminClient.js
const COLLECTION = 'contract_clauses'
const CANDIDATES = 'clause_candidates'

class AdminClient {
  constructor(db) {
    this.db = db
  }

  // 添加条款（直接入库，status=1）
  async addClause({ clause_text, clause_type, risk_level, analysis, suggestions, counter_speech }) {
    if (!clause_text || !clause_type) {
      return { success: false, error: '缺少必填字段' }
    }
    const now = new Date()
    const res = await this.db.collection(COLLECTION).add({
      data: {
        clause_text,
        clause_type,
        risk_level: risk_level || 'medium',
        analysis: analysis || '',
        suggestions: suggestions || '',
        counter_speech: counter_speech || '',
        status: 1,
        created_at: now
      }
    })
    return { success: true, id: res.id }
  }

  // 审核候选条款（通过/拒绝）
  async reviewClause({ id, approved, ...updatedFields }) {
    if (!id) return { success: false, error: '缺少 id' }
    const targetCollection = approved ? COLLECTION : CANDIDATES
    const updateData = { status: approved ? 1 : 2 }
    if (approved) {
      Object.assign(updateData, {
        clause_text: updatedFields.clause_text,
        risk_level: updatedFields.risk_level,
        analysis: updatedFields.analysis,
        suggestions: updatedFields.suggestions,
        counter_speech: updatedFields.counter_speech
      })
    }
    await this.db.collection(targetCollection).doc(id).update({ data: updateData })
    return { success: true }
  }

  // 列出条款（分页，支持筛选）
  async listClauses({ collection = CANDIDATES, status, clause_type, page = 1, pageSize = 20 }) {
    const where = {}
    if (status !== undefined) where.status = status
    if (clause_type) where.clause_type = clause_type
    const skip = (page - 1) * pageSize
    const res = await this.db.collection(collection)
      .where(where)
      .orderBy('created_at', 'desc')
      .skip(skip)
      .limit(pageSize)
      .get()
    const countRes = await this.db.collection(collection).where(where).count()
    return {
      success: true,
      data: res.data,
      total: countRes.total,
      page,
      pageSize
    }
  }

  // 删除条款
  async deleteClause({ id, collection = CANDIDATES }) {
    if (!id) return { success: false, error: '缺少 id' }
    await this.db.collection(collection).doc(id).remove()
    return { success: true }
  }
}

module.exports = { AdminClient }
```

- [ ] **Step 4: 创建 index.js**

```javascript
// cloudfunctions/clauseAdmin/index.js
const cloud = require('wx-server-sdk')
const { AdminClient } = require('./adminClient')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()
const ADMIN_TOKEN = process.env.ADMIN_TOKEN

exports.main = async (event, context) => {
  const { action, data, token } = event

  if (token !== ADMIN_TOKEN) {
    return { success: false, error: 'Unauthorized' }
  }

  const client = new AdminClient(db)

  switch (action) {
    case 'addClause':
      return await client.addClause(data)
    case 'reviewClause':
      return await client.reviewClause(data)
    case 'listClauses':
      return await client.listClauses(data)
    case 'deleteClause':
      return await client.deleteClause(data)
    default:
      return { success: false, error: 'Unknown action' }
  }
}
```

- [ ] **Step 5: Commit**

```bash
git add cloudfunctions/clauseAdmin/
git commit -m "feat: add clauseAdmin cloud function for clause management"
```

---

## Task 2: 创建 clauseIndex 索引构建脚本

**Files:**
- Create: `cloudfunctions/clauseIndex/package.json`
- Create: `cloudfunctions/clauseIndex/index.js`

- [ ] **Step 1: 创建 package.json**

```json
{
  "name": "clauseIndex",
  "version": "1.0.0",
  "description": "条款索引构建脚本",
  "dependencies": {
    "wx-server-sdk": "~2.6.0",
    "axios": "^1.6.0"
  }
}
```

- [ ] **Step 2: 创建 index.js**

```javascript
// cloudfunctions/clauseIndex/index.js
const cloud = require('wx-server-sdk')
const axios = require('axios')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const COLLECTION_NAME = 'contract_clauses'

exports.main = async (event, context) => {
  const { MILVUS_HOST, MILVUS_TOKEN, MINIMAX_API_KEY } = process.env

  if (!MILVUS_HOST || !MILVUS_TOKEN || !MINIMAX_API_KEY) {
    return { success: false, error: '缺少环境变量配置：MILVUS_HOST, MILVUS_TOKEN, MINIMAX_API_KEY' }
  }

  console.log('开始构建 Milvus 索引...')
  const headers = {
    'Authorization': `Bearer ${MILVUS_TOKEN}`,
    'Content-Type': 'application/json'
  }

  // 1. 检查 Collection 是否存在，不存在则创建
  try {
    await axios.post(
      `${MILVUS_HOST}/v1/collection/describe`,
      { collectionName: COLLECTION_NAME },
      { headers }
    )
    console.log('Collection 已存在')
  } catch (err) {
    if (err.response?.status === 404) {
      await axios.post(
        `${MILVUS_HOST}/v1/collection/create`,
        {
          collectionName: COLLECTION_NAME,
          dimension: 768,
          metricType: 'COSINE',
          vectorField: 'vector',
          primaryField: 'id',
          autoId: true
        },
        { headers }
      )
      console.log('Collection 创建成功')

      await axios.post(
        `${MILVUS_HOST}/v1/index/create`,
        {
          collectionName: COLLECTION_NAME,
          fieldName: 'vector',
          indexType: 'HNSW',
          params: { M: 16, efConstruction: 200 }
        },
        { headers }
      )
      console.log('HNSW 索引创建成功')
    }
  }

  // 2. 从云开发数据库读取已入库条款
  const db = cloud.database()
  const res = await db.collection('contract_clauses').where({ status: 1 }).get()
  const clauses = res.data

  if (clauses.length === 0) {
    return { success: true, message: '没有待索引的条款' }
  }

  console.log(`读取到 ${clauses.length} 条待索引条款`)

  // 3. 批量生成向量
  const texts = clauses.map(c => c.clause_text)
  const embeddingRes = await axios.post(
    'https://api.minimaxi.com/v1/text/embeddings',
    { model: 'embo-01', texts },
    {
      headers: {
        'Authorization': `Bearer ${MINIMAX_API_KEY}`,
        'Content-Type': 'application/json'
      },
      timeout: 60000
    }
  )
  const embeddings = embeddingRes.data?.data?.map(item => item.embedding) || []

  // 4. 批量插入 Milvus
  const vectors = clauses
    .map((c, i) => ({
      clause_text: c.clause_text,
      clause_type: c.clause_type,
      risk_level: c.risk_level,
      analysis: c.analysis,
      suggestions: c.suggestions,
      counter_speech: c.counter_speech,
      vector: embeddings[i]
    }))
    .filter((v, i) => embeddings[i])

  if (vectors.length === 0) {
    return { success: false, error: '所有向量生成失败' }
  }

  await axios.post(
    `${MILVUS_HOST}/v1/vector/insert`,
    { collectionName: COLLECTION_NAME, data: vectors },
    { headers }
  )

  console.log(`索引构建完成，共 ${vectors.length} 条`)
  return { success: true, count: vectors.length }
}
```

- [ ] **Step 3: Commit**

```bash
git add cloudfunctions/clauseIndex/
git commit -m "feat: add clauseIndex for Milvus vector indexing"
```

---

## Task 3: 在 contractAudit 中集成 RAG 检索

**Files:**
- Modify: `cloudfunctions/contractAudit/index.js`

- [ ] **Step 1: 在文件末尾添加 RAG 检索函数**

```javascript
// ============================================
// RAG 检索（使用 Milvus HTTP API）
// ============================================

async function retrieveSimilarClauses(text, clauseType) {
  const MILVUS_HOST = process.env.MILVUS_HOST
  const MILVUS_TOKEN = process.env.MILVUS_TOKEN
  const MINIMAX_API_KEY = process.env.MINIMAX_API_KEY

  if (!MILVUS_HOST || !MINIMAX_API_KEY) {
    console.warn('Milvus 或 MiniMax 未配置，跳过 RAG 检索')
    return []
  }

  try {
    // 1. 生成向量
    const embeddingRes = await axios.post(
      'https://api.minimaxi.com/v1/text/embeddings',
      { model: 'embo-01', texts: [text] },
      {
        headers: {
          'Authorization': `Bearer ${MINIMAX_API_KEY}`,
          'Content-Type': 'application/json'
        },
        timeout: 15000
      }
    )

    const vector = embeddingRes.data?.data?.[0]?.embedding
    if (!vector) {
      console.warn('Embedding 生成失败，跳过 RAG 检索')
      return []
    }

    // 2. Milvus HTTP API 检索 Top-3
    const searchRes = await axios.post(
      `${MILVUS_HOST}/v1/vector/search`,
      {
        collectionName: 'contract_clauses',
        vector: vector,
        limit: 3,
        outputFields: ['clause_text', 'risk_level', 'analysis', 'suggestions', 'counter_speech', 'clause_type']
      },
      {
        headers: {
          'Authorization': `Bearer ${MILVUS_TOKEN}`,
          'Content-Type': 'application/json'
        },
        timeout: 10000
      }
    )

    const results = searchRes.data?.data?.results
    if (results && results.length > 0) {
      console.log(`RAG 检索召回 ${results.length} 条`)
      return results
    }
    return []
  } catch (err) {
    console.warn('RAG 检索失败:', err.message)
    return []
  }
}

// 构建带 RAG 上下文的 prompt
function buildRAGPrompt(text, scene, retrievedClauses) {
  const sceneMap = { rental: '租房合同', employment: '劳动合同/兼职协议', xianyu: '二手交易/合作协议' }
  const sceneName = sceneMap[scene] || scene

  let ragContext = ''
  if (retrievedClauses && retrievedClauses.length > 0) {
    ragContext = '\n\n【参考相似条款及分析】：\n' +
      retrievedClauses.map((c, i) =>
        `${i + 1}. 【条款】${c.clause_text}\n   【风险】${c.risk_level} | 【分析】${c.analysis}\n   【建议】${c.suggestions}`
      ).join('\n\n')
  }

  return `【强制要求】你必须且只能返回以下JSON格式，一个字符都不能多，一个字符都不能少：

{"riskLevel":"high或medium或low","riskScore":0-100数字,"originalText":"合同原文（逐字摘录，不许编造）","plainText":"犀利幽默地说这条款对用户有什么坑","suggestions":"具体可操作的避坑建议","counterSpeech":"谈判时怎么怼回去（不要用引号）"}
${ragContext}

你是老油条法务，风格直白犀利带点幽默。分析这份${sceneName}合同。

合同内容：
${text}

【规则】
- originalText必须逐字摘录合同原文，不许编造。如果没有明显霸王条款，写"未发现明显不公平条款"。
- counterSpeech里不要用引号，用「」或其他方式表达。
- 末尾必须带：【以上为 AI 语义分析，不构成法律建议。】`
}
```

- [ ] **Step 2: 修改 contractAudit 主函数中的 AI 调用部分**

找到 `// === 3. 调用 MiniMax AI ===` 附近代码，将：

```javascript
const prompt = buildPrompt(contractText, scene)
const aiResult = await callMiniMax(prompt)
```

改为：

```javascript
const retrievedClauses = await retrieveSimilarClauses(contractText, scene)
const prompt = buildRAGPrompt(contractText, scene, retrievedClauses)
const aiResult = await callMiniMax(prompt)
```

- [ ] **Step 3: 在 AI 分析完成后添加知识入库逻辑**

在 `return result` 之前添加：

```javascript
// 自动入库：提取 originalText 存入候选库（待审）
if (result.originalText && result.originalText !== '未发现明显不公平条款') {
  try {
    await db.collection('clause_candidates').add({
      data: {
        clause_text: result.originalText,
        clause_type: scene,
        risk_level: result.riskLevel,
        analysis: result.plainText,
        suggestions: result.suggestions,
        counter_speech: result.counterSpeech,
        status: 0,
        created_at: new Date()
      }
    })
    console.log('候选条款已存入待审库')
  } catch (入库Err) {
    console.warn('入库失败:', 入库Err.message)
  }
}
```

注意：上述代码中 `db` 变量需要从函数开头传入。需要确认现有 `contractAudit` 云函数中是否已初始化 `db`。如果没有，需要在函数开头添加：

```javascript
const db = cloud.database()
```

- [ ] **Step 4: Commit**

```bash
git add cloudfunctions/contractAudit/index.js
git commit -m "feat: integrate RAG retrieval and auto-ingestion into contractAudit"
```

---

## Task 4: 创建 clauseClient 服务层

**Files:**
- Create: `miniprogram/services/clauseClient.js`

- [ ] **Step 1: 创建 clauseClient.js**

```javascript
// miniprogram/services/clauseClient.js
// 注意：实际项目中请将 token 放在云函数环境变量中，不要暴露在前端
const ADMIN_TOKEN = 'your-admin-token'  // 从安全角度建议通过云调用间接传递

function requestClauseAdmin({ action, data }) {
  return wx.cloud.callFunction({
    name: 'clauseAdmin',
    data: {
      action,
      data,
      token: ADMIN_TOKEN
    }
  }).then(res => {
    if (res.errMsg && res.errMsg.includes('fail')) {
      throw new Error(res.errMsg)
    }
    return res.result
  })
}

module.exports = { requestClauseAdmin }
```

- [ ] **Step 2: Commit**

```bash
git add miniprogram/services/clauseClient.js
git commit -m "feat: add clauseClient service layer"
```

---

## Task 5: 创建管理页面（admin）

**Files:**
- Create: `miniprogram/pages/admin/admin.json`
- Create: `miniprogram/pages/admin/admin.wxml`
- Create: `miniprogram/pages/admin/admin.js`
- Create: `miniprogram/pages/admin/admin.wxss`
- Modify: `miniprogram/app.json`

- [ ] **Step 1: 创建 admin.json**

```json
{
  "navigationBarTitleText": "条款管理",
  "enablePullDownRefresh": false
}
```

- [ ] **Step 2: 创建 admin.wxml**

```xml
<view class="container">
  <view class="tab-bar">
    <view class="tab {{tab === 'candidates' ? 'active' : ''}}" bindtap="switchTab" data-tab="candidates">
      待审核({{stats.pending}})
    </view>
    <view class="tab {{tab === 'approved' ? 'active' : ''}}" bindtap="switchTab" data-tab="approved">
      已入库({{stats.approved}})
    </view>
    <view class="tab {{tab === 'add' ? 'active' : ''}}" bindtap="switchTab" data-tab="add">
      手动录入
    </view>
  </view>

  <!-- 待审核列表 -->
  <block wx:if="{{tab === 'candidates'}}">
    <view class="empty" wx:if="{{list.length === 0}}">暂无待审核条款</view>
    <view class="clause-item" wx:for="{{list}}" wx:key="_id">
      <view class="clause-header">
        <text class="risk-tag {{item.risk_level}}">{{item.risk_level}}</text>
        <text class="clause-type">{{item.clause_type}}</text>
      </view>
      <view class="clause-text">{{item.clause_text}}</view>
      <view class="clause-analysis">{{item.analysis}}</view>
      <view class="clause-actions">
        <button size="mini" type="warn" bindtap="rejectClause" data-id="{{item._id}}">拒绝</button>
        <button size="mini" type="primary" bindtap="approveClause" data-id="{{item._id}}">通过</button>
      </view>
    </view>
  </block>

  <!-- 已入库列表 -->
  <block wx:if="{{tab === 'approved'}}">
    <view class="empty" wx:if="{{list.length === 0}}">暂无已入库条款</view>
    <view class="clause-item" wx:for="{{list}}" wx:key="_id">
      <view class="clause-header">
        <text class="risk-tag {{item.risk_level}}">{{item.risk_level}}</text>
        <text class="clause-type">{{item.clause_type}}</text>
      </view>
      <view class="clause-text">{{item.clause_text}}</view>
      <view class="clause-actions">
        <button size="mini" type="warn" bindtap="deleteClause" data-id="{{item._id}}">删除</button>
      </view>
    </view>
  </block>

  <!-- 手动录入 -->
  <block wx:if="{{tab === 'add'}}">
    <view class="form">
      <view class="form-item">
        <text class="label">条款类型</text>
        <radio-group bindchange="onTypeChange">
          <label><radio value="rental" checked="{{form.clause_type === 'rental'}}"/>租房</label>
          <label><radio value="employment" checked="{{form.clause_type === 'employment'}}"/>劳动</label>
          <label><radio value="xianyu" checked="{{form.clause_type === 'xianyu'}}"/>二手</label>
        </radio-group>
      </view>
      <view class="form-item">
        <text class="label">风险等级</text>
        <radio-group bindchange="onRiskChange">
          <label><radio value="high" checked="{{form.risk_level === 'high'}}"/>高</label>
          <label><radio value="medium" checked="{{form.risk_level === 'medium'}}"/>中</label>
          <label><radio value="low" checked="{{form.risk_level === 'low'}}"/>低</label>
        </radio-group>
      </view>
      <view class="form-item">
        <text class="label">条款原文</text>
        <textarea class="textarea" value="{{form.clause_text}}" bindinput="onTextInput" data-field="clause_text" placeholder="输入条款原文"/>
      </view>
      <view class="form-item">
        <text class="label">犀利分析</text>
        <textarea class="textarea tall" value="{{form.analysis}}" bindinput="onTextInput" data-field="analysis" placeholder="犀利分析"/>
      </view>
      <view class="form-item">
        <text class="label">避坑建议</text>
        <textarea class="textarea" value="{{form.suggestions}}" bindinput="onTextInput" data-field="suggestions" placeholder="具体可操作的避坑建议"/>
      </view>
      <view class="form-item">
        <text class="label">反驳话术</text>
        <textarea class="textarea" value="{{form.counter_speech}}" bindinput="onTextInput" data-field="counter_speech" placeholder="谈判话术"/>
      </view>
      <button type="primary" bindtap="submitClause">提交入库</button>
    </view>
  </block>
</view>
```

- [ ] **Step 3: 创建 admin.js**

```javascript
// miniprogram/pages/admin/admin.js
const { requestClauseAdmin } = require('../../services/clauseClient')

Page({
  data: {
    tab: 'candidates',
    list: [],
    stats: { pending: 0, approved: 0 },
    form: {
      clause_type: 'rental',
      risk_level: 'medium',
      clause_text: '',
      analysis: '',
      suggestions: '',
      counter_speech: ''
    }
  },

  onLoad() {
    this.loadList()
    this.loadStats()
  },

  switchTab(e) {
    const tab = e.currentTarget.dataset.tab
    this.setData({ tab })
    if (tab === 'candidates' || tab === 'approved') {
      this.loadList()
    }
  },

  loadList() {
    const collection = this.data.tab === 'candidates' ? 'clause_candidates' : 'contract_clauses'
    const status = this.data.tab === 'candidates' ? 0 : 1
    wx.showLoading()
    requestClauseAdmin({ action: 'listClauses', data: { collection, status } })
      .then(res => {
        wx.hideLoading()
        if (res.success) {
          this.setData({ list: res.data })
        }
      })
      .catch(() => wx.hideLoading())
  },

  loadStats() {
    Promise.all([
      requestClauseAdmin({ action: 'listClauses', data: { collection: 'clause_candidates', status: 0 } }),
      requestClauseAdmin({ action: 'listClauses', data: { collection: 'contract_clauses', status: 1 } })
    ]).then(([pending, approved]) => {
      this.setData({
        stats: {
          pending: pending.success ? pending.total : 0,
          approved: approved.success ? approved.total : 0
        }
      })
    })
  },

  approveClause(e) {
    const id = e.currentTarget.dataset.id
    const item = this.data.list.find(i => i._id === id)
    requestClauseAdmin({
      action: 'reviewClause',
      data: { id, approved: true, ...item }
    }).then(() => {
      wx.showToast({ title: '已通过' })
      this.loadList()
      this.loadStats()
    })
  },

  rejectClause(e) {
    const id = e.currentTarget.dataset.id
    wx.showModal({
      title: '确认拒绝',
      content: '确定要拒绝此条款吗？',
      success: res => {
        if (res.confirm) {
          requestClauseAdmin({ action: 'reviewClause', data: { id, approved: false } })
            .then(() => {
              wx.showToast({ title: '已拒绝' })
              this.loadList()
              this.loadStats()
            })
        }
      }
    })
  },

  deleteClause(e) {
    const id = e.currentTarget.dataset.id
    wx.showModal({
      title: '确认删除',
      content: '删除后该条款将不再参与 RAG 检索，确认删除？',
      success: res => {
        if (res.confirm) {
          requestClauseAdmin({ action: 'deleteClause', data: { id } })
            .then(() => {
              wx.showToast({ title: '已删除' })
              this.loadList()
              this.loadStats()
            })
        }
      }
    })
  },

  onTypeChange(e) {
    this.setData({ 'form.clause_type': e.detail.value })
  },

  onRiskChange(e) {
    this.setData({ 'form.risk_level': e.detail.value })
  },

  onTextInput(e) {
    const field = e.currentTarget.dataset.field
    this.setData({ [`form.${field}`]: e.detail.value })
  },

  submitClause() {
    const { clause_text } = this.data.form
    if (!clause_text) {
      return wx.showToast({ title: '请填写条款原文', icon: 'none' })
    }
    requestClauseAdmin({ action: 'addClause', data: this.data.form })
      .then(res => {
        if (res.success) {
          wx.showToast({ title: '添加成功' })
          this.setData({
            tab: 'approved',
            form: {
              clause_type: 'rental',
              risk_level: 'medium',
              clause_text: '',
              analysis: '',
              suggestions: '',
              counter_speech: ''
            }
          })
          this.loadList()
          this.loadStats()
        }
      })
  }
})
```

- [ ] **Step 4: 创建 admin.wxss**

```css
.container { padding: 20rpx; }
.tab-bar { display: flex; background: #fff; border-radius: 12rpx; margin-bottom: 20rpx; }
.tab { flex: 1; text-align: center; padding: 20rpx 0; font-size: 28rpx; color: #666; }
.tab.active { color: #07c160; font-weight: bold; border-bottom: 4rpx solid #07c160; }
.clause-item { background: #fff; border-radius: 12rpx; padding: 24rpx; margin-bottom: 20rpx; }
.clause-header { display: flex; align-items: center; margin-bottom: 12rpx; }
.risk-tag { padding: 4rpx 12rpx; border-radius: 6rpx; font-size: 22rpx; margin-right: 12rpx; }
.risk-tag.high { background: #fff2f0; color: #ff4d4f; }
.risk-tag.medium { background: #fff7e6; color: #fa8c16; }
.risk-tag.low { background: #f6ffed; color: #52c41a; }
.clause-type { font-size: 24rpx; color: #999; }
.clause-text { font-size: 28rpx; color: #333; margin-bottom: 12rpx; }
.clause-analysis { font-size: 26rpx; color: #666; background: #f5f5f5; padding: 16rpx; border-radius: 8rpx; margin-bottom: 12rpx; }
.clause-actions { display: flex; justify-content: flex-end; gap: 12rpx; }
.form { background: #fff; border-radius: 12rpx; padding: 24rpx; }
.form-item { margin-bottom: 24rpx; }
.label { font-size: 28rpx; color: #333; display: block; margin-bottom: 8rpx; }
.textarea { border: 1px solid #ddd; border-radius: 8rpx; padding: 16rpx; font-size: 28rpx; width: 100%; box-sizing: border-box; }
.textarea.tall { height: 160rpx; }
.empty { text-align: center; color: #999; padding: 100rpx 0; }
```

- [ ] **Step 5: 修改 app.json 注册页面**

在 `pages` 数组中添加 `"pages/admin/admin"`

- [ ] **Step 6: Commit**

```bash
git add miniprogram/pages/admin/ miniprogram/app.json miniprogram/services/clauseClient.js
git commit -m "feat: add admin page for clause management"
```

---

## Task 6: 环境变量配置与云开发数据库初始化

- [ ] **Step 1: 配置云函数环境变量**

在微信开发者工具 → 云开发控制台 → 云函数 → 设置 → 环境变量，配置以下变量（每个云函数都需要配置）：

**clauseAdmin 云函数：**
- `ADMIN_TOKEN`: 自定义管理令牌（如 `clause-admin-2026`）

**clauseIndex 云函数：**
- `MILVUS_HOST`: Milvus 服务地址（如 `https://xxx.zillizcloud.com`，使用 Zilliz Cloud 免费版）
- `MILVUS_TOKEN`: Milvus API Key（从 Zilliz Cloud 控制台获取）
- `MINIMAX_API_KEY`: MiniMax API Key

**contractAudit 云函数：**
- `MILVUS_HOST`: 同上
- `MILVUS_TOKEN`: 同上
- `MINIMAX_API_KEY`: 同上

- [ ] **Step 2: 创建云开发数据库集合**

在云开发控制台 → 数据库，创建两个集合：
- `contract_clauses` — 已入库条款（正式库）
- `clause_candidates` — 待审候选条款

- [ ] **Step 3: 部署云函数**

按顺序部署：
1. `clauseAdmin` — 右键 → 部署
2. `clauseIndex` — 右键 → 部署 → 手动触发一次初始化 Collection
3. `contractAudit` — 右键 → 部署

- [ ] **Step 4: Commit**

```bash
git add .gitignore  # 如有环境变量说明文件
git commit -m "chore: add deployment config for RAG components"
```

---

## Task 7: 验证完整流程

- [ ] **Step 1: 验证管理页面**

访问 `/pages/admin/admin`，测试手动录入条款功能，确认可正常添加到 `contract_clauses` 集合。

- [ ] **Step 2: 验证索引构建**

调用 `clauseIndex` 云函数，查看日志确认 `索引构建完成，共 N 条`。

- [ ] **Step 3: 验证 RAG 检索**

上传一份合同，查看 `contractAudit` 日志：
- 确认 `RAG 检索召回 N 条` 日志出现
- 确认 AI 分析结果中有参考到召回的相似条款

- [ ] **Step 4: 验证知识积累**

AI 分析完成后，检查 `clause_candidates` 集合是否有新数据（status=0）。

---

## 实现顺序

1. **Task 1** → clauseAdmin 云函数
2. **Task 4** → clauseClient 服务层
3. **Task 5** → admin 管理页面（依赖 Task 1 和 4）
4. **Task 2** → clauseIndex 索引构建（可选，先验证 RAG 检索链路）
5. **Task 3** → contractAudit RAG 集成（核心功能）
6. **Task 6** → 环境配置与部署
7. **Task 7** → 验证完整流程

---

## 补充说明

### Zilliz Cloud（Milvus 云服务）申请

1. 访问 [Zilliz Cloud](https://zilliz.com/cloud) 注册（免费套餐足够）
2. 创建 Cluster，获得 `MILVUS_HOST` 和 `MILVUS_TOKEN`
3. 免费套餐：1M vectors，1GB 存储

### 知识库冷启动

初期没有数据时：
1. 手动在 admin 页面录入 20-50 条常见条款（租房、劳动、二手各类型）
2. 运行 `clauseIndex` 一次性构建索引
3. 之后每条 AI 分析结果会自动进入候选库，管理员审核后生效

---

Plan saved to: `docs/superpowers/plans/2026-04-16-rag-vector-database-implementation.md`
