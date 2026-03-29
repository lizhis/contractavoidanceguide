// miniprogram/services/upload.js
const { FILE_TYPES } = require('../utils/constant')

/**
 * 上传文件到云存储
 * @param {string} tempFilePath - 临时文件路径
 * @returns {Promise<string>} 云存储文件 ID
 */
function uploadToCloud(tempFilePath) {
  const ext = tempFilePath.split('.').pop().toLowerCase()
  const cloudPath = `contracts/${Date.now()}.${ext}`

  return wx.cloud.uploadFile({
    cloudPath,
    filePath: tempFilePath
  }).then(res => {
    return res.fileID
  })
}

/**
 * 从聊天记录选择文件（PDF/Word）
 * @returns {Promise<Object>} { tempFilePath, fileType }
 */
function chooseFromMessage() {
  return new Promise((resolve, reject) => {
    wx.chooseMessageFile({
      count: 1,
      type: 'file',
      extension: ['pdf', 'doc', 'docx'],
      success: res => {
        const tempFilePath = res.tempFiles[0].path
        const ext = tempFilePath.split('.').pop().toLowerCase()
        let fileType = FILE_TYPES.PDF
        if (ext === 'doc' || ext === 'docx') {
          fileType = FILE_TYPES.WORD
        }
        resolve({ tempFilePath, fileType })
      },
      fail: reject
    })
  })
}

/**
 * 从相册/拍照选择图片
 * @returns {Promise<Object>} { tempFilePath, fileType }
 */
function chooseFromMedia() {
  return new Promise((resolve, reject) => {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      success: res => {
        const tempFilePath = res.tempFiles[0].tempFilePath
        resolve({ tempFilePath, fileType: FILE_TYPES.IMAGE })
      },
      fail: reject
    })
  })
}

module.exports = {
  uploadToCloud,
  chooseFromMessage,
  chooseFromMedia
}
