// miniprogram/pages/index/index.js
const { SCENES } = require('../../utils/constant')

Page({
  data: {
    // 将 SCENES 对象转换为数组供 wxml 遍历
    sceneList: Object.values(SCENES)
  },

  /**
   * 卡片点击事件，跳转到上传页
   * @param {Object} e - 事件对象
   */
  onCardTap(e) {
    const scene = e.currentTarget.dataset.scene
    wx.navigateTo({
      url: `/pages/upload/upload?scene=${scene}`
    })
  }
})
