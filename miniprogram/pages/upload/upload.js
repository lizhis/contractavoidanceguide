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
        // 2. 调用 AI 审计云函数
        return requestContractAudit({
          fileID,
          fileType: this.data.fileType,
          scene: this.data.scene,
          stream: false
        })
      })
      .then(result => {
        // 3. 跳转到报告页，传递结果
        wx.navigateTo({
          url: `/pages/report/report?result=${encodeURIComponent(JSON.stringify(result))}`
        })
      })
      .catch(err => {
        console.error('审核失败', err)
        wx.showToast({ title: '审核失败，请重试', icon: 'none' })
        this.setData({ loading: false })
      })
  }
})