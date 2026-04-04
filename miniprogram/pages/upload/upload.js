// miniprogram/pages/upload/upload.js
const { SCENES } = require('../../utils/constant')
const { chooseFromMessage, chooseFromMedia, uploadToCloud } = require('../../services/upload')
const { requestContractAudit } = require('../../services/ai-client')

Page({
  data: {
    scene: '',          // 场景 key
    sceneInfo: {},      // 场景详情对象
    hasFile: false,      // 是否已选择文件
    fileType: '',       // 文件类型
    tempFilePath: '',    // 临时文件路径
    uploadTip: '点击上传合同文件',
    uploadType: 'message',  // 当前上传方式
    loading: false
  },

  onLoad(query) {
    const scene = query.scene || 'rental'
    this.setData({
      scene,
      sceneInfo: SCENES[scene] || SCENES.rental
    })
  },

  /**
   * 上传区域点击（默认触发聊天选择）
   */
  onUploadTap() {
    if (this.data.uploadType === 'message') {
      this.onChooseFromMessage()
    } else {
      this.onChooseFromMedia()
    }
  },

  /**
   * 从聊天记录选择文件
   */
  onChooseFromMessage() {
    this.setData({ uploadType: 'message' })
    chooseFromMessage()
      .then(({ tempFilePath, fileType }) => {
        this.setData({
          hasFile: true,
          tempFilePath,
          fileType,
          uploadTip: '已选择文件: ' + tempFilePath.split('/').pop()
        })
      })
      .catch(err => {
        if (err.errMsg !== 'chooseMessageFile:fail cancel') {
          wx.showToast({ title: '选择失败', icon: 'none' })
        }
      })
  },

  /**
   * 从相册/拍照选择
   */
  onChooseFromMedia() {
    this.setData({ uploadType: 'media' })
    chooseFromMedia()
      .then(({ tempFilePath, fileType }) => {
        this.setData({
          hasFile: true,
          tempFilePath,
          fileType,
          uploadTip: '已选择图片: ' + tempFilePath.split('/').pop()
        })
      })
      .catch(err => {
        if (err.errMsg !== 'chooseMedia:fail cancel') {
          wx.showToast({ title: '选择失败', icon: 'none' })
        }
      })
  },

  /**
   * 提交审核
   */
  onSubmit() {
    if (!this.data.hasFile || this.data.loading) return

    this.setData({ loading: true })

    // 1. 上传到云存储
    uploadToCloud(this.data.tempFilePath)
      .then(fileID => {
        // 2. 图片类型先调用 OCR 识别文字
        if (this.data.fileType === 'image') {
          wx.showLoading({ title: '正在识别图片文字...' })
          return this.doOCR(fileID)
            .then(ocrText => {
              wx.hideLoading()
              console.log('OCR 识别完成，文字长度:', ocrText ? ocrText.length : 0)
              return { fileID, ocrText }
            })
        }
        return { fileID, ocrText: null }
      })
      .then(({ fileID, ocrText }) => {
        // 3. 调用 AI 审计云函数
        wx.showLoading({ title: 'AI 分析中...' })
        return requestContractAudit({
          fileID,
          fileType: this.data.fileType,
          scene: this.data.scene,
          ocrText: ocrText,
          stream: false
        })
      })
      .then(result => {
        console.log('审核成功，准备跳转报告页')
        // 4. 跳转到报告页，传递结果（通过 Storage 避免 URL 长度限制）
        wx.setStorage({
          key: 'auditResult',
          data: result,
          success: () => {
            console.log('setStorage 成功，准备 navigateTo')
            wx.navigateTo({
              url: '/pages/report/report',
              success: () => console.log('navigateTo 成功'),
              fail: (err) => console.error('navigateTo 失败:', err)
            })
          },
          fail: (err) => {
            console.error('setStorage 失败:', err)
            wx.showToast({ title: '页面跳转失败', icon: 'none' })
          }
        })
      })
      .catch(err => {
        console.error('审核失败', err)
        if (err.error && err.errorType) {
          wx.hideLoading()
          wx.showModal({
            title: '内容包含敏感信息',
            content: err.errorMessage + '\n\n建议：' + err.suggestion,
            showCancel: false,
            confirmText: '我知道了'
          })
        } else {
          wx.showToast({ title: '审核失败，请重试', icon: 'none' })
        }
        this.setData({ loading: false })
      })
  },

  /**
   * 调用 OCR 识别图片文字
   * @param {string} fileID - 云存储文件 ID
   * @returns {Promise<string>} 识别出的文字
   */
  doOCR(fileID) {
    return wx.cloud.callFunction({
      name: 'ocrRecognize',
      data: { fileID }
    }).then(res => {
      console.log('OCR 云函数返回:', JSON.stringify(res))
      if (res.result) {
        if (res.result.success && res.result.text) {
          return res.result.text
        }
        // OCR 返回了但失败了，显示具体错误
        console.warn('OCR 识别失败:', res.result.error || '未知错误')
        wx.showToast({
          title: 'OCR 识别失败: ' + (res.result.error || '未知错误'),
          icon: 'none',
          duration: 3000
        })
        return null
      }
      // 云函数调用本身失败
      console.error('OCR 云函数调用失败:', res)
      wx.showToast({
        title: 'OCR 云函数调用失败',
        icon: 'none',
        duration: 3000
      })
      return null
    }).catch(err => {
      console.error('OCR 调用失败:', err)
      wx.showToast({
        title: 'OCR 调用异常: ' + (err.message || err.errMsg || '未知错误'),
        icon: 'none',
        duration: 3000
      })
      return null
    })
  }
})