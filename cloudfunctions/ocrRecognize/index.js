// cloudfunctions/ocrRecognize/index.js
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

// 云函数入口函数
exports.main = async (event, context) => {
  const { fileID, type = 'photo' } = event

  if (!fileID) {
    return { success: false, error: '缺少图片fileID参数' }
  }

  try {
    // 1. 获取图片临时公网URL（OCR接口需要可访问的图片地址）
    const { fileList } = await cloud.getTempFileURL({
      fileList: [fileID]
    })
    const imgUrl = fileList[0].tempFileURL

    if (!imgUrl) {
      return { success: false, error: '获取图片URL失败' }
    }

    // 2. 调用微信官方OCR：通用印刷体识别
    const ocrRes = await cloud.openapi.ocr.printedText({
      type: type,
      imgUrl: imgUrl
    })

    // 3. 格式化返回结果（提取纯文字）
    const recognizeText = ocrRes.result.items
      .map(item => item.text)
      .join('\n')

    return {
      success: true,
      text: recognizeText,
      rawData: ocrRes.result
    }
  } catch (err) {
    console.error('OCR 识别失败:', err)
    return {
      success: false,
      error: err.errMsg || err.message || 'OCR识别失败',
      detail: err
    }
  }
}
