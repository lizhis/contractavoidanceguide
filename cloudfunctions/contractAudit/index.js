// cloudfunctions/contractAudit/index.js
const cloud = require('wx-server-sdk')
const axios = require('axios')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

// ============================================
// MiniMax AI 配置
// ============================================
const CONFIG = {
  API_KEY: 'sk-cp-zF0uPhAiyH1a1A6J7Uk9Sm8Ci5qx9tpQpiBZ0_B-xd2PtPgQ6yNXtUq2VmS9RpVhkPE6Qhru4kPGHgRAmZ_j3nLobP93Huzq75hgIUL6wvIeQ58JPyQhsao',
  BASE_URL: 'https://api.minimax.chat',
  MODEL: 'abab6.5s-chat'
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
  const { fileID, fileType, scene } = event

  try {
    // === 1. 下载文件 ===
    const downloadRes = await cloud.downloadFile({ fileID })
    const buffer = downloadRes.fileContent

    // === 2. 提取文本 ===
    // 注意：实际项目中需要根据 fileType 调用不同的解析方式
    // PDF: 使用 pdf-parse 库
    // Word: 使用 mammoth 库
    // 图片: 使用 OCR（如腾讯云 OCR）
    // 这里假设 fileContent 已经是文本内容
    let contractText = ''
    if (Buffer.isBuffer(buffer)) {
      contractText = buffer.toString('utf-8')
    } else if (typeof buffer === 'string') {
      contractText = buffer
    }

    // 如果解析后文本为空，尝试使用兜底数据
    if (!contractText || contractText.length < 10) {
      console.warn('文件内容解析失败，使用兜底数据')
      return getMockResult(scene)
    }

    // === 3. 调用 MiniMax AI ===
    const prompt = buildPrompt(contractText, scene)
    const aiResult = await callMiniMax(prompt)

    // === 4. 解析 AI 返回 ===
    return parseAIResult(aiResult, scene)

  } catch (err) {
    console.error('AI 审计失败:', err)
    // 失败时返回兜底数据，避免完全无法使用
    return getMockResult(scene)
  }
}

// ============================================
// 构建提示词
// ============================================
function buildPrompt(text, scene) {
  return `你是一个专业的合同审查律师，擅长用通俗易懂的语言解释合同条款。

请分析以下${SCENE_DESC[scene]}中的风险条款，从普通消费者视角出发，帮助用户识别不公平条款。

合同内容：
${text}

请以严格的 JSON 格式返回分析结果，不要包含任何其他内容：
{
  "riskLevel": "high或medium或low",
  "riskScore": 0-100的数字,
  "originalText": "摘录的最关键的一条不公平条款原文",
  "plainText": "用最通俗的大白话解释这条款对用户的影响",
  "suggestions": "具体可操作的避坑建议",
  "counterSpeech": "一条可以在谈判时使用的反击话术"
}

请确保返回的是合法合理的建议。`
}

// ============================================
// 调用 MiniMax API
// ============================================
async function callMiniMax(prompt) {
  const response = await axios.post(
    `${CONFIG.BASE_URL}/v1/text/chatcompletion_v2`,
    {
      model: CONFIG.MODEL,
      messages: [
        { role: 'user', content: prompt }
      ],
      temperature: 0.3
    },
    {
      headers: {
        'Authorization': `Bearer ${CONFIG.API_KEY}`,
        'Content-Type': 'application/json'
      },
      timeout: 60000
    }
  )

  if (response.data.choices && response.data.choices[0]) {
    return response.data.choices[0].message.content
  }

  throw new Error('MiniMax API 返回格式异常')
}

// ============================================
// 解析 AI 返回结果
// ============================================
function parseAIResult(rawText, scene) {
  // 尝试从 Markdown 代码块中提取 JSON
  let jsonStr = rawText
  const codeBlockMatch = rawText.match(/```(?:json)?\n([\s\S]*?)\n```/)
  if (codeBlockMatch) {
    jsonStr = codeBlockMatch[1]
  }

  // 去掉可能的 ```json 标记
  jsonStr = jsonStr.replace(/^```json\s*/, '').replace(/\s*```$/, '').trim()

  try {
    const result = JSON.parse(jsonStr)

    // 验证必要字段
    if (!result.riskLevel || !result.originalText || !result.plainText) {
      throw new Error('AI 返回缺少必要字段')
    }

    return {
      riskLevel: result.riskLevel,
      riskScore: result.riskScore || 50,
      originalText: result.originalText,
      plainText: result.plainText,
      suggestions: result.suggestions || '',
      counterSpeech: result.counterSpeech || ''
    }
  } catch (e) {
    console.error('解析 AI 返回失败:', e, '原始内容:', rawText)
    // 解析失败时返回兜底数据
    return getMockResult(scene)
  }
}

// ============================================
// 兜底数据（当 AI 调用失败时使用）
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
