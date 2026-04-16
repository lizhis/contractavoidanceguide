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