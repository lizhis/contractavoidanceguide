// cloudfunctions/clauseIndex/index.js
const cloud = require('wx-server-sdk')
const axios = require('axios')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const COLLECTION_NAME = 'contract_clauses'

exports.main = async (event, context) => {
  const { MILVUS_HOST, MILVUS_TOKEN, MINIMAX_API_KEY, MINIMAX_GROUP_ID } = process.env

  if (!MILVUS_HOST || !MILVUS_TOKEN || !MINIMAX_API_KEY || !MINIMAX_GROUP_ID) {
    return { success: false, error: '缺少环境变量配置：MILVUS_HOST, MILVUS_TOKEN, MINIMAX_API_KEY, MINIMAX_GROUP_ID' }
  }

  console.log('开始构建 Milvus 索引...')
  console.log('MILVUS_HOST:', MILVUS_HOST)

  const headers = {
    'Authorization': `Bearer ${MILVUS_TOKEN}`,
    'Content-Type': 'application/json'
  }

  // 1. 尝试获取 Collection 信息，判断是否存在
  let collectionExists = false
  try {
    const descRes = await axios.post(
      `${MILVUS_HOST}/v2/collection/describe`,
      { collectionName: COLLECTION_NAME },
      { headers, timeout: 10000 }
    )
    if (descRes.data?.collection_name) {
      collectionExists = true
      console.log('Collection 已存在')
    }
  } catch (err) {
    const status = err.response?.status
    const msg = err.response?.data?.message || err.message
    console.log('Collection describe 结果:', status, msg)
    // 404 表示不存在，其他错误继续尝试
    if (status === 404 || msg.includes('not found') || msg.includes('NotFound')) {
      collectionExists = false
    } else {
      // 其他错误不阻塞流程，尝试继续
      console.warn('describe 返回非404错误，继续流程:', msg)
      collectionExists = true  // 假设存在，避免重复创建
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
  console.log('调用 MiniMax Embedding 生成向量，文本数:', texts.length)
  const embeddingRes = await axios.post(
    `https://api.minimax.chat/v1/embeddings?GroupId=${MINIMAX_GROUP_ID}`,
    {
      model: 'embo-01',
      texts: texts,
      type: 'db'
    },
    {
      headers: {
        'Authorization': `Bearer ${MINIMAX_API_KEY}`,
        'Content-Type': 'application/json'
      },
      timeout: 60000
    }
  )
  console.log('Embedding API 响应状态:', embeddingRes.status)
  console.log('Embedding API 响应数据:', JSON.stringify(embeddingRes.data).substring(0, 500))
  // MiniMax 返回格式：{ vectors: [[0.1, 0.2, ...], ...] }
  const vectors = embeddingRes.data?.vectors
  const embeddings = (vectors && Array.isArray(vectors)) ? vectors : []
  console.log('向量生成完成，有效向量:', embeddings.filter(e => e && e.length > 0).length)

  // 4. 构造插入数据
  const clauseData = clauses
    .map((c, i) => ({
      clause_text: c.clause_text,
      clause_type: c.clause_type || '',
      risk_level: c.risk_level || 'medium',
      analysis: c.analysis || '',
      suggestions: c.suggestions || '',
      counter_speech: c.counter_speech || '',
      vector: embeddings[i]
    }))
    .filter((v, i) => embeddings[i] && embeddings[i].length > 0)

  if (clauseData.length === 0) {
    return { success: false, error: '所有向量生成失败' }
  }

  // 5. 插入 Milvus
  console.log('插入 Milvus，向量数:', clauseData.length)
  try {
    const insertRes = await axios.post(
      `${MILVUS_HOST}/v1/vector/insert`,
      {
        collectionName: COLLECTION_NAME,
        data: clauseData
      },
      { headers, timeout: 30000 }
    )
    console.log('插入结果:', JSON.stringify(insertRes.data).substring(0, 200))
  } catch (err) {
    const msg = err.response?.data?.message || err.message
    console.error('插入失败:', msg)
    return { success: false, error: 'Milvus 插入失败: ' + msg }
  }

  console.log(`索引构建完成，共 ${clauseData.length} 条`)
  return { success: true, count: clauseData.length }
}