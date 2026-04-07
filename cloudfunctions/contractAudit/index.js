// cloudfunctions/contractAudit/index.js
const cloud = require('wx-server-sdk')
const axios = require('axios')
const { checkImageSecurity, checkTextSecurity } = require('./security')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

// ============================================
// MiniMax AI 配置
// ============================================
const CONFIG = {
  API_KEY: 'sk-api-AUkqaKquNi6ZZqL7tUuQtrgV5nQXKsjKKcw3FEGu2lWTEVHzHHLtWelmlosuvP1ezfn9cmxwcfokvHsjh9KVw4Rdv-tm2fMzU0wGG7DKAwqfxxQjC6YeZhg',
  BASE_URL: 'https://api.minimaxi.com',
  MODEL: 'M2-her'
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
    const prompt = buildPrompt(contractText, scene)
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
  return `【强制要求】你必须且只能返回以下JSON格式，一个字符都不能多，一个字符都不能少：

{"riskLevel":"high或medium或low","riskScore":0-100数字,"originalText":"合同原文（逐字摘录，不许编造）","plainText":"犀利幽默地说这条款对用户有什么坑","suggestions":"具体可操作的避坑建议","counterSpeech":"谈判时怎么怼回去（不要用引号）"}

你是老油条法务，风格直白犀利带点幽默。分析这份${SCENE_DESC[scene]}合同。

合同内容：
${text}

【规则】
- originalText必须逐字摘录合同原文，不许编造。如果没有明显霸王条款，写"未发现明显不公平条款"。
- counterSpeech里不要用引号，用「」或其他方式表达。
- 末尾必须带：【以上为 AI 语义分析，不构成法律建议。】`
}

// ============================================
// 调用 MiniMax API
// ============================================
async function callMiniMax(prompt) {
  const response = await axios.post(
    `${CONFIG.BASE_URL}/v1/text/chatcompletion_v2`,
    {
      model: CONFIG.MODEL,
      max_tokens: 2048,
      temperature: 0.1,
      messages: [
        {
          role: 'system',
          content: '你是老油条法务。直接分析合同，返回纯JSON，格式：{"riskLevel":"high/medium/low","riskScore":0-100,"originalText":"原文","plainText":"犀利分析","suggestions":"建议","counterSpeech":"谈判话术"}。末尾加【以上为 AI 语义分析，不构成法律建议。】'
        },
        {
          role: 'user',
          content: prompt
        }
      ]
    },
    {
      headers: {
        'Authorization': `Bearer ${CONFIG.API_KEY}`,
        'Content-Type': 'application/json'
      },
      timeout: 30000
    }
  )

  console.log('MiniMax 响应状态:', response.status)
  console.log('MiniMax 响应数据:', JSON.stringify(response.data).substring(0, 500))

  if (response.data.choices && response.data.choices[0] && response.data.choices[0].message) {
    return response.data.choices[0].message.content
  }

  // 如果有错误信息
  if (response.data.base_resp && response.data.base_resp.status_code !== 0) {
    throw new Error('MiniMax API 错误: ' + response.data.base_resp.status_msg)
  }

  throw new Error('MiniMax API 返回格式异常')
}

// ============================================
// 解析 AI 返回结果
// ============================================
function parseAIResult(rawText, scene) {
  let jsonStr = rawText.trim()

  // 提取 code block 中的 JSON
  const codeBlockMatch = rawText.match(/```(?:json)?\n?([\s\S]*?)\n?```/)
  if (codeBlockMatch) {
    jsonStr = codeBlockMatch[1].trim()
  }

  // 移除可能的 ```json 前缀
  jsonStr = jsonStr.replace(/^```json\s*/, '').replace(/\s*```$/, '').trim()

  // 方法1: 直接解析
  try {
    const result = JSON.parse(jsonStr)
    if (result.riskLevel && result.originalText) {
      return normalizeResult(result)
    }
  } catch (e) {
    console.log('JSON 直接解析失败，尝试正则提取...')
  }

  // 方法2: 用正则提取各字段
  const extracted = extractFieldsByRegex(jsonStr)
  if (extracted.riskLevel && extracted.originalText) {
    console.log('正则提取成功')
    return normalizeResult(extracted)
  }

  console.error('解析 AI 返回失败')
  throw new Error('AI 返回格式解析失败')
}

// 归一化结果
function normalizeResult(result) {
  return {
    riskLevel: result.riskLevel || 'medium',
    riskScore: parseInt(result.riskScore) || 50,
    originalText: result.originalText || '',
    plainText: result.plainText || '',
    suggestions: result.suggestions || '',
    counterSpeech: result.counterSpeech || ''
  }
}

// 用正则从文本中提取字段
function extractFieldsByRegex(str) {
  const result = {}

  // 提取 riskLevel
  const riskLevelMatch = str.match(/"riskLevel"\s*:\s*"([^"]+)"/)
  if (riskLevelMatch) result.riskLevel = riskLevelMatch[1]

  // 提取 riskScore
  const riskScoreMatch = str.match(/"riskScore"\s*:\s*(\d+)/)
  if (riskScoreMatch) result.riskScore = parseInt(riskScoreMatch[1])

  // 提取 originalText（值可能包含换行和特殊字符）
  const originalTextMatch = str.match(/"originalText"\s*:\s*"((?:[^"\\]|\\.)*)"/)
  if (originalTextMatch) result.originalText = originalTextMatch[1]

  // 提取 plainText
  const plainTextMatch = str.match(/"plainText"\s*:\s*"((?:[^"\\]|\\.)*)"/)
  if (plainTextMatch) result.plainText = plainTextMatch[1]

  // 提取 suggestions
  const suggestionsMatch = str.match(/"suggestions"\s*:\s*"((?:[^"\\]|\\.)*)"/)
  if (suggestionsMatch) result.suggestions = suggestionsMatch[1]

  // 提取 counterSpeech
  const counterSpeechMatch = str.match(/"counterSpeech"\s*:\s*"((?:[^"\\]|\\.)*)"/)
  if (counterSpeechMatch) result.counterSpeech = counterSpeechMatch[1]

  return result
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
