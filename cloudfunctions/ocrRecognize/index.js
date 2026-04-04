// cloudfunctions/ocrRecognize/index.js
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

// 云函数入口函数
exports.main = async (event, context) => {
  const { fileID, type = 'photo' } = event

  console.log('OCR 云函数被调用, fileID:', fileID, 'type:', type)

  if (!fileID) {
    return { success: false, error: '缺少图片fileID参数' }
  }

  try {
    // 1. 获取图片临时公网URL（OCR接口需要可访问的图片地址）
    console.log('开始获取临时文件URL...')
    const { fileList } = await cloud.getTempFileURL({
      fileList: [fileID]
    })
    console.log('getTempFileURL 返回:', JSON.stringify(fileList))

    if (!fileList || !fileList[0]) {
      return { success: false, error: '获取文件列表失败' }
    }

    const imgUrl = fileList[0].tempFileURL
    console.log('图片 URL:', imgUrl)

    if (!imgUrl) {
      return { success: false, error: '获取图片URL失败' }
    }

    // 2. 调用微信官方OCR：通用印刷体识别
    console.log('开始调用 OCR API...')
    const ocrRes = await cloud.openapi.ocr.printedText({
      type: type,
      imgUrl: imgUrl
    })
    console.log('OCR API 返回:', JSON.stringify(ocrRes).substring(0, 500))

    // 3. 格式化返回结果（提取纯文字）
    // OCR 返回结构是扁平的: { items: [...], imgSize: {...}, errMsg: '...', errCode: 0 }
    const items = ocrRes.items || []
    if (!items || items.length === 0) {
      console.warn('OCR 结果为空:', ocrRes)
      return {
        success: false,
        error: 'OCR 未识别到文字',
        rawData: ocrRes
      }
    }

    const recognizeText = items.map(item => item.text).join('\n')

    console.log('识别文字长度:', recognizeText.length)
    return {
      success: true,
      text: recognizeText,
      rawData: ocrRes
    }
  } catch (err) {
    console.error('OCR 识别失败:', err)
    console.error('错误码:', err.code, '错误信息:', err.errMsg)
    return {
      success: false,
      error: err.errMsg || err.message || 'OCR识别失败',
      errorCode: err.code,
      detail: err
    }
  }
}
