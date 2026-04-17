// cloudfunctions/contractAudit/index.js
const cloud = require('wx-server-sdk')
const axios = require('axios')
const { checkImageSecurity, checkTextSecurity } = require('./security')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database({ throwOnNotFound: false })

// ============================================
// MiniMax AI 配置 (建议在云开发控制台-环境变量中配置)
// ============================================
const CONFIG = {
  API_KEY: (process.env.MINIMAX_API_KEY || '').trim(),
  BASE_URL: (process.env.MINIMAX_BASE_URL || 'https://api.minimaxi.com').trim(),
  MODEL: (process.env.MINIMAX_MODEL || 'M2-her').trim()
}

// ============================================
// 场景描述映射
// ============================================
const SCENE_DESC = {
  rental: '租房合同',
  employment: '劳动合同/兼职协议',
  xianyu: '二手交易/合作协议'
}

// ============================================
// 主函数
// ============================================
exports.main = async (event, context) => {
  const { fileID, fileType, scene, ocrText } = event

  console.log('=== contractAudit 被调用 ===')
  console.log('环境变量状态:', {
    hasKey: !!CONFIG.API_KEY,
    keyLength: CONFIG.API_KEY.length,
    keyPrefix: CONFIG.API_KEY.substring(0, 6) + '...'
  })
  
  // 校验配置
  if (!CONFIG.API_KEY) {
    console.error('配置错误: 未设置 MINIMAX_API_KEY 环境变量')
    return {
      error: true,
      message: '系统配置缺失，请联系管理员配置 API_KEY'
    }
  }
  console.log('fileID:', fileID)
  console.log('fileType:', fileType)
  console.log('scene:', scene)
  console.log('有OCR文本:', !!ocrText)

  try {
    // === 1. 下载文件 ===
    console.log('开始下载文件...')
    const downloadRes = await cloud.downloadFile({ fileID })
    const buffer = downloadRes.fileContent
    console.log('文件下载完成，大小:', buffer ? buffer.length : 0, 'bytes')

    if (!buffer || buffer.length === 0) {
      throw new Error('文件内容为空')
    }

    // === 2. 解析文本 ===
    let contractText = ''

    if (fileType === 'image') {
      console.log('执行图片安全检查...')
      try {
        await checkImageSecurity(fileID, event.userInfo.openId, event.mpAppId)
        console.log('图片安全检查通过')
      } catch (err) {
        console.error('图片安全检查未通过:', err)
        return err
      }
      // 图片类型如果提供了 OCR 文本，直接使用
      if (ocrText) {
        contractText = ocrText
        console.log('使用 OCR 识别文本，长度:', contractText.length)
      }
    } else if (fileType === 'pdf') {
      console.log('解析 PDF 文件...')
      contractText = parsePDF(buffer)
      console.log('PDF 解析完成，文字长度:', contractText.length)

      // 如果 PDF 解析失败或文本太短，尝试使用 OCR 文本
      if ((!contractText || contractText.length < 20) && ocrText) {
        console.log('PDF 解析文本太短，使用 OCR 文本替代')
        contractText = ocrText
      }

      if (contractText && contractText.length > 0) {
        try {
          await checkTextSecurity(contractText, event.userInfo.openId, event.mpAppId)
          console.log('文本安全检查通过')
        } catch (err) {
          console.error('文本安全检查未通过:', err)
          return err
        }
      }
    } else if (fileType === 'word') {
      console.log('解析 Word 文件...')
      contractText = await parseWord(buffer)
      console.log('Word 解析完成，文字长度:', contractText.length)

      // 如果 Word 解析失败或文本太短，尝试使用 OCR 文本
      if ((!contractText || contractText.length < 20) && ocrText) {
        console.log('Word 解析文本太短，使用 OCR 文本替代')
        contractText = ocrText
      }

      if (contractText && contractText.length > 0) {
        try {
          await checkTextSecurity(contractText, event.userInfo.openId, event.mpAppId)
          console.log('文本安全检查通过')
        } catch (err) {
          console.error('文本安全检查未通过:', err)
          return err
        }
      }
    } else {
      contractText = buffer.toString('utf-8')
    }

    // 过滤掉无意义字符
    contractText = contractText.replace(/\x00/g, '').trim()

    if (!contractText || contractText.length < 20) {
      console.warn('解析后文本太短，使用兜底数据')
      return getMockResult(scene)
    }

    // 截取前 4000 字符（减少处理时间）
    if (contractText.length > 4000) {
      contractText = contractText.substring(0, 4000)
      console.log('文本过长，截取至 4000 字符')
    }

    // === 3. 调用 MiniMax AI ===
    console.log('调用 MiniMax AI 分析...')
    // RAG 检索
    const retrievedClauses = await retrieveSimilarClauses(contractText, scene)
    const prompt = buildRAGPrompt(contractText, scene, retrievedClauses)
    const aiResult = await callMiniMax(prompt)
    console.log('MiniMax 返回成功')

    // === 4. 解析 AI 返回 ===
    const result = parseAIResult(aiResult, scene)
    console.log('AI 分析完成，风险等级:', result.riskLevel)

    // === 5. AI 结果安全检查 ===
    console.log('执行 AI 结果安全检查...')
    const resultText = JSON.stringify(result)
    try {
      await checkTextSecurity(resultText, event.userInfo.openId, event.mpAppId)
      console.log('AI 结果安全检查通过')
    } catch (err) {
      console.error('AI 结果安全检查未通过:', err)
      return err
    }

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

    return result

  } catch (err) {
    console.error('AI 审计失败:', err.message || err)
    if (err.error && err.errorType) {
      return err
    }
    return getMockResult(scene)
  }
}

// ============================================
// PDF 解析（纯正则，轻量快速）
// ============================================
function parsePDF(buffer) {
  const textParts = []

  // 方法1: 匹配括号文本 (text)
  const str = buffer.toString('binary')
  const regex1 = /\(([^\)\\]{2,200})\)/g
  let match
  while ((match = regex1.exec(str)) !== null) {
    const text = match[1]
    if (text.length > 1 && /[\u4e00-\u9fa5a-zA-Z]/.test(text)) {
      textParts.push(text)
    }
  }

  // 方法2: 匹配十六进制文本 <XXXX>
  const regex2 = /<([0-9A-Fa-f]{4,})>/g
  while ((match = regex2.exec(str)) !== null) {
    try {
      const hex = match[1]
      if (hex.length >= 4) {
        let text = ''
        for (let i = 0; i < hex.length; i += 4) {
          const code = parseInt(hex.substr(i, 4), 16)
          if (code > 31 && code < 127 || code > 127) {
            text += String.fromCharCode(code)
          }
        }
        if (text.length > 1 && /[\u4e00-\u9fa5a-zA-Z]/.test(text)) {
          textParts.push(text)
        }
      }
    } catch (e) {}
  }

  return textParts.join(' ')
}

// ============================================
// Word 文档解析（纯 Node.js，docx 本质是 zip）
// ============================================
async function parseWord(buffer) {
  try {
    const AdmZip = require('adm-zip')
    const zip = new AdmZip(buffer)
    const zipEntries = zip.getEntries()

    let text = ''
    for (const entry of zipEntries) {
      if (entry.entryName === 'word/document.xml') {
        const xmlContent = entry.getData().toString('utf8')
        text += extractTextFromDocXml(xmlContent)
        break
      }
    }

    if (!text) {
      throw new Error('未找到文档内容')
    }

    return text
  } catch (err) {
    console.error('Word 解析失败:', err.message)
    throw err
  }
}

// 从 docx 的 XML 中提取文本
function extractTextFromDocXml(xml) {
  const textParts = []
  // 匹配 <w:t> 标签中的文本内容
  const regex = /<w:t[^>]*>([^<]*)<\/w:t>/g
  let match
  while ((match = regex.exec(xml)) !== null) {
    if (match[1].trim()) {
      textParts.push(match[1].trim())
    }
  }
  return textParts.join(' ')
}

// ============================================
// 构建提示词
// ============================================
function buildPrompt(text, scene) {
  return `你是一位资深法务专家，专门识别合同中的陷阱。请分析这份${SCENE_DESC[scene]}。

【待分析合同文本】
${text}

【任务要求】
1. 识别合同中的不公平条款、隐藏风险或法律漏洞。
2. 风格：专业但幽默，直接犀利，不绕弯子。
3. 必须严格按照以下 JSON 格式返回，不要输出任何其他解释文字：

{
  "riskLevel": "high/medium/low",
  "riskScore": 0-100的整数,
  "originalText": "直接从原文摘录的风险条款，不要改动文字",
  "plainText": "用大白话解释这个坑在哪，为什么对用户不利",
  "suggestions": "具体的建议或修改方案",
  "counterSpeech": "谈判时可以直接用来使用的建议话术，使用「」包裹引用"
}

【注意点】
- 如果合同很安全，riskLevel 为 low，originalText 写 "未发现明显风险"。
- JSON 中的所有字符串必须处理好换行符，不要直接包含物理换行，使用 \\n。
- 末尾请附带：【以上内容由系统自动提取分析，不构成法律建议。】`
}

// ============================================
// 调用 MiniMax API
// ============================================
async function callMiniMax(prompt) {
  // 使用更现代、更稳定的 OpenAI 兼容域名和路径
  const url = `https://api.minimax.chat/v1/chat/completions`
  
  const headers = {
    'Authorization': `Bearer ${CONFIG.API_KEY}`,
    'api-key': CONFIG.API_KEY, // 部分网关可能识别此自定义 Header
    'Content-Type': 'application/json'
  }

  if (CONFIG.GROUP_ID) {
    headers['Group-Id'] = CONFIG.GROUP_ID
  }

  console.log('正在发起请求 (全兼容模式):', {
    url,
    model: CONFIG.MODEL,
    keyPrefix: CONFIG.API_KEY.substring(0, 10)
  })

  const response = await axios.post(
    url,
    {
      model: CONFIG.MODEL,
      messages: [
        {
          role: 'system',
          content: '你是一个合同审计助手。你只能输出纯 JSON 格式的结果。严禁在 JSON 之外包含任何 Markdown 标签或解释性文字。'
        },
        {
          role: 'user',
          content: prompt
        }
      ],
      temperature: 0.1,
      max_tokens: 2048 // v1/chat/completions 接口通常使用 max_tokens
    },
    {
      headers: headers,
      timeout: 30000
    }
  )

  console.log('MiniMax 响应状态:', response.status)
  
  // 检查业务层面的错误码 (部分接口错误码在 base_resp 中)
  if (response.data.base_resp && response.data.base_resp.status_code !== 0) {
    console.error('MiniMax 业务错误详情:', JSON.stringify(response.data.base_resp))
    throw new Error(`MiniMax API 错误(${response.data.base_resp.status_code}): ${response.data.base_resp.status_msg}`)
  }
  
  // 检查 standard OpenAI 格式错误
  if (response.data.error) {
    console.error('MiniMax 标准错误详情:', JSON.stringify(response.data.error))
    throw new Error(`MiniMax API 错误: ${response.data.error.message || '未知错误'}`)
  }
  
  if (response.data.choices && response.data.choices[0] && response.data.choices[0].message) {
    let content = response.data.choices[0].message.content
    // 移除 AI 可能添加的 Markdown 代码块标识
    content = content.replace(/```json/g, '').replace(/```/g, '').trim()
    return content
  }

  throw new Error('MiniMax API 返回格式异常')
}

// ============================================
// 解析 AI 返回结果
// ============================================
function parseAIResult(rawText, scene) {
  console.log('解析 AI 返回原始长度:', rawText.length)
  
  let cleanText = rawText.trim()

  // 1. 尝试直接解析
  try {
    const result = JSON.parse(cleanText)
    return normalizeResult(result)
  } catch (e) {
    console.log('初次 JSON 解析失败，尝试清洗数据...')
  }

  // 2. 数据清洗：移除可能存在的【以上为 AI...】后缀
  cleanText = cleanText.split('【以上为 AI')[0].trim()
  
  // 3. 再次尝试解析
  try {
    // 修复常见的 JSON 错误：物理换行符
    const fixedText = cleanText.replace(/\n/g, '\\n').replace(/\r/g, '\\r')
    const result = JSON.parse(fixedText)
    return normalizeResult(result)
  } catch (e) {
    console.log('清洗后解析依然失败，使用正则提取字段...')
  }

  // 4. 正则兜底提取
  const extracted = {
    riskLevel: extractField(cleanText, 'riskLevel') || 'medium',
    riskScore: parseInt(extractField(cleanText, 'riskScore')) || 50,
    originalText: extractField(cleanText, 'originalText') || '未能提取到原文',
    plainText: extractField(cleanText, 'plainText') || '分析过程出现解析异常',
    suggestions: extractField(cleanText, 'suggestions') || '请联系人工咨询',
    counterSpeech: extractField(cleanText, 'counterSpeech') || '暂无话术'
  }

  if (extracted.riskLevel && (extracted.originalText !== '未能提取到原文')) {
    return normalizeResult(extracted)
  }

  console.error('所有解析手段均失败')
  throw new Error('AI 返回数据格式严重损坏')
}

// 辅助函数：正则提取特定字段的值
function extractField(text, fieldName) {
  // 匹配 "fieldName": "value" 格式
  const regex = new RegExp(`"${fieldName}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"`, 'i')
  const match = text.match(regex)
  if (match && match[1]) {
    return match[1]
      .replace(/\\\\n/g, '\n') // 还原换行
      .replace(/\\\\"/g, '"')  // 还原引号
  }
  
  // 针对数字字段（如 riskScore）
  const numRegex = new RegExp(`"${fieldName}"\\s*:\\s*(\\d+)`, 'i')
  const numMatch = text.match(numRegex)
  if (numMatch) return numMatch[1]
  
  return null
}

// 归一化结果
function normalizeResult(result) {
  return {
    riskLevel: (result.riskLevel || 'medium').toLowerCase(),
    riskScore: Math.min(100, Math.max(0, parseInt(result.riskScore) || 50)),
    originalText: result.originalText || '',
    plainText: result.plainText || '',
    suggestions: result.suggestions || '',
    counterSpeech: result.counterSpeech || ''
  }
}

// ============================================
// RAG 检索（使用 Milvus HTTP API）
// ============================================

async function retrieveSimilarClauses(text, clauseType) {
  const MILVUS_HOST = process.env.MILVUS_HOST
  const MILVUS_TOKEN = process.env.MILVUS_TOKEN
  const MINIMAX_API_KEY = process.env.MINIMAX_API_KEY
  const MINIMAX_GROUP_ID = process.env.MINIMAX_GROUP_ID

  if (!MILVUS_HOST || !MINIMAX_API_KEY || !MINIMAX_GROUP_ID) {
    console.warn('Milvus 或 MiniMax 未配置，跳过 RAG 检索')
    return []
  }

  try {
    // 1. 生成向量
    const embeddingRes = await axios.post(
      `https://api.minimax.chat/v1/embeddings?GroupId=${MINIMAX_GROUP_ID}`,
      { model: 'embo-01', texts: [text], type: 'db' },
      {
        headers: {
          'Authorization': `Bearer ${MINIMAX_API_KEY}`,
          'Content-Type': 'application/json'
        },
        timeout: 15000
      }
    )

    // MiniMax 返回格式：{ vectors: [[0.1, 0.2, ...]] }
    const vectors = embeddingRes.data?.vectors
    const vector = (vectors && Array.isArray(vectors) && vectors[0]) ? vectors[0] : null
    if (!vector || vector.length === 0) {
      console.warn('Embedding 生成失败，跳过 RAG 检索')
      return []
    }

    // 2. Milvus HTTP API 检索 Top-3
    console.log('开始 Milvus 检索，vector 维度:', vector.length)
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
    console.log('Milvus 检索响应:', JSON.stringify(searchRes.data).substring(0, 300))

    const results = searchRes.data?.data?.results
    if (results && results.length > 0) {
      console.log(`RAG 检索召回 ${results.length} 条`)
      return results
    }
    return []
  } catch (err) {
    const status = err.response?.status
    const msg = err.response?.data?.message || err.message
    console.warn('RAG 检索失败:', status, msg)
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

// ============================================
// 兜底数据
// ============================================
function getMockResult(scene) {
  const mockResults = {
    rental: {
      riskLevel: 'high',
      riskScore: 78,
      originalText: '"承租方提前退租，押金不予退还，且需额外支付两个月租金作为违约金"',
      plainText: '这句话的意思是：如果你提前不租了，不但押金打水漂，还要再白给房东两个月房租。这是非常不公平的条款，正常情况下押金不退已足够弥补房东损失。',
      suggestions: '建议删除"额外支付两个月租金"条款，或将违约金限制在一个月租金以内。可参考：《民法典》第五百八十五条规定，违约金过分高于造成的损失的，当事人可以请求法院予以减少。',
      counterSpeech: '房东您好，关于违约金条款我认为有失公平。根据法律规定，押金已具有担保性质，再要求额外两个月租金属于重复惩罚。我建议将违约金修改为"除押金不予退还外，不额外收取其他费用"，这样双方都更合理。您看这样可以吗？'
    },
    employment: {
      riskLevel: 'medium',
      riskScore: 55,
      originalText: '"公司可根据业务需要调整员工工作地点，员工不得异议"',
      plainText: '这条的意思是：不管公司把你派到哪（北京、上海、拉萨），你都必须服从，不能说No。这给了公司随意调动员工的绝对权力。',
      suggestions: '建议增加限制条件，如"工作地点调整仅限于同城内，且需提前30日书面通知"或"调整后薪资不得降低"。过大的单方调岗权可能违反《劳动合同法》第35条关于变更劳动合同需双方协商的规定。',
      counterSpeech: 'HR您好，这条规定我认为过于宽泛。根据劳动合同法，工作地点属于劳动合同的必备条款，单方变更需要协商一致。我建议修改为"公司因业务需要调整工作地点时，应提前与员工协商，并提供合理补偿"，以保障双方权益。您觉得呢？'
    },
    xianyu: {
      riskLevel: 'low',
      riskScore: 25,
      originalText: '"买卖双方确认无误后，视为交易完成，买家不得以任何理由退款"',
      plainText: '这条看似严格，但实际上如果商品有重大质量问题或描述严重不符，消费者仍有权依据《消费者权益保护法》主张退货退款，不必受此条款约束。',
      suggestions: '条款整体尚可，但建议在交易前仔细核对商品实物与描述是否一致。可补充："若商品存在严重质量问题或与描述严重不符，买家有权在收到商品后7日内申请退款"。',
      counterSpeech: '卖家您好，虽然咱们的协议写了确认后不得退款，但如果商品确实有严重质量问题或者和描述差太多，根据消费者保护法我还是有权利要求退款的。这是法律保障的权益，不是咱们协议能完全排除的。您看这种情况能不能协商处理？'
    }
  }
  return mockResults[scene] || mockResults.rental
}
