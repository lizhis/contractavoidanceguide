// miniprogram/services/ai-client.js
const { SCENES } = require('../utils/constant')

/**
 * AI 审计接口抽象层
 * 预留接口，具体 AI 引擎（Claude/混元/DeepSeek）后续可替换此处
 *
 * @param {Object} params - 输入参数
 * @param {string} params.fileID - 云存储文件 ID
 * @param {string} params.fileType - 文件类型: 'pdf' | 'word' | 'image'
 * @param {string} params.scene - 场景: 'rental' | 'employment' | 'xianyu'
 * @param {string} params.ocrText - 图片 OCR 识别文本（可选）
 * @param {boolean} params.stream - 是否流式输出（预留）
 * @returns {Promise<Object>} 审计结果
 */
function requestContractAudit({ fileID, fileType, scene, ocrText, stream = false }) {
  return wx.cloud.callFunction({
    name: 'contractAudit',
    data: {
      fileID,
      fileType,
      scene,
      ocrText,
      stream
    }
  }).then(res => {
    console.log('wx.cloud.callFunction 返回:', JSON.stringify(res))
    // cloud.callFunction 成功时 errMsg = "cloud.callFunction:ok"
    // 只有包含 "fail" 才是真正的错误
    if (res.errMsg && res.errMsg.includes('fail')) {
      throw new Error(res.errMsg)
    }
    return res.result
  }).catch(err => {
    console.error('ai-client 错误:', err)
    throw err
  })
}

module.exports = {
  requestContractAudit
}
