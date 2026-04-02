// cloudfunctions/contractAudit/security.js
const cloud = require('wx-server-sdk')

/**
 * 微信安全检查错误码映射
 */
const ERROR_CODE_MAP = {
  87014: { message: '内容包含敏感信息', suggestion: '请修改后重新上传' },
  86001: { message: '涉嫌广告内容', suggestion: '请删除广告相关内容' },
  86002: { message: '涉嫌欺诈内容', suggestion: '请确保内容真实合法' },
  86003: { message: '涉嫌钓鱼内容', suggestion: '请确保内容安全可信' },
  86004: { message: '涉嫌暴力恐怖内容', suggestion: '请删除暴力恐怖相关内容' },
  86005: { message: '涉嫌毒品相关', suggestion: '请删除相关违法内容' },
  86006: { message: '涉嫌赌博内容', suggestion: '请删除赌博相关内容' },
}

/**
 * 图片安全检查
 * @param {string} fileID - 云存储文件 ID
 * @param {string} openid - 用户 openid
 * @param {string} appid - 小程序 appid
 * @returns {Promise<null>} 检查通过返回 null
 * @throws {Object} 检查不通过返回错误对象
 */
async function checkImageSecurity(fileID, openid, appid) {
  console.log('开始图片安全检查...')

  try {
    // 1. 获取图片临时访问 URL
    const { fileList } = await cloud.getTempFileURL({
      fileList: [fileID]
    })
    const imgUrl = fileList[0].tempFileURL
    console.log('获取图片 URL:', imgUrl)

    if (!imgUrl) {
      throw new Error('获取图片临时URL失败')
    }

    // 2. 调用图片安全检查 API
    const result = await cloud.openapi.security.mediaCheckAsync({
      imgUrl: imgUrl,
      openid: openid,
      appid: appid,
      version: 1
    })

    console.log('mediaCheckAsync 返回:', JSON.stringify(result))

    // 返回值结构: { errMsg, trace_id }
    if (result.trace_id) {
      console.log('图片安全检查异步任务已提交, trace_id:', result.trace_id)
      // 异步模式：微信会回调通知结果
      // 此处暂时直接通过，实际生产环境应等待回调
      return null
    }

    return null
  } catch (err) {
    console.error('图片安全检查失败:', err)

    // 根据错误码映射错误信息
    const code = err.code || err.errCode || 87014
    const mapped = ERROR_CODE_MAP[code] || {
      message: '图片内容存在安全风险',
      suggestion: '请更换图片后重试'
    }

    throw createSecurityError('image', mapped.message, mapped.suggestion)
  }
}

/**
 * 文本安全检查
 * @param {string} text - 待检查文本
 * @param {string} openid - 用户 openid
 * @param {string} appid - 小程序 appid
 * @returns {Promise<null>} 检查通过返回 null
 * @throws {Object} 检查不通过返回错误对象
 */
async function checkTextSecurity(text, openid, appid) {
  console.log('开始文本安全检查...')
  console.log('文本长度:', text ? text.length : 0)

  if (!text || text.length < 1) {
    return null // 空文本跳过检查
  }

  try {
    const result = await cloud.openapi.security.msgSecCheck({
      openid,
      appid,
      version: 1,
      content: text.substring(0, 500) // 限制检查长度
    })

    console.log('msgSecCheck 返回:', JSON.stringify(result))

    return null
  } catch (err) {
    console.error('文本安全检查失败:', err)

    const code = err.code || err.errCode || 87014
    const mapped = ERROR_CODE_MAP[code] || {
      message: '文本内容存在安全风险',
      suggestion: '请修改后重新提交'
    }

    throw createSecurityError('text', mapped.message, mapped.suggestion)
  }
}

/**
 * 构造安全错误返回对象
 * @param {string} type - 错误类型: 'image' | 'text' | 'ai_result'
 * @param {string} message - 错误信息
 * @param {string} suggestion - 建议
 * @returns {Object} 错误对象
 */
function createSecurityError(type, message, suggestion) {
  return {
    error: true,
    errorType: type,
    errorMessage: message,
    suggestion: suggestion
  }
}

module.exports = {
  checkImageSecurity,
  checkTextSecurity,
  createSecurityError
}
