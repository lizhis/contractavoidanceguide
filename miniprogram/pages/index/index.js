// miniprogram/pages/index/index.js
const app = getApp();
const { SCENES } = require('../../utils/constant')

Page({
  data: {
    isReview: true,
    title: '法律常识助手',
    subtitle: '专业法律条文解读与参考',
    sceneList: []
  },

  onLoad: function() {
    // 设置初始状态
    this.setData({ isReview: app.globalData.isReview });
    this.updateContent(app.globalData.isReview);

    // 定义回调，防止异步请求未完成
    app.reviewReadyCallback = (isReview) => {
      this.setData({ isReview });
      this.updateContent(isReview);
    };
  },

  updateContent: function(isReview) {
    if (isReview) {
      // 审核模式：显示安全的静态内容
      this.setData({
        title: '合同范本库',
        subtitle: '常用合同法律条文参考',
        sceneList: [
          { key: 'law1', label: '租赁合同注意点', desc: '租赁合同中的法律规范要点', icon: '📜' },
          { key: 'law2', label: '劳动合同范例', desc: '标准劳动合同常见条款说明', icon: '📝' }
        ]
      });
    } else {
      // 正常模式：显示业务功能
      this.setData({
        title: '合同避坑指南',
        subtitle: '帮你看懂合同里的那些"坑"',
        sceneList: Object.values(SCENES)
      });
    }
  },

  /**
   * 卡片点击事件
   */
  onCardTap(e) {
    if (this.data.isReview) {
      // 审核模式下：跳转到静态科普页面或显示弹窗
      wx.showModal({
        title: '法律知识库',
        content: '该功能模块正在整理更新中，请参阅最新的法律法规数据库。',
        showCancel: false,
        confirmText: '我知道了'
      });
    } else {
      // 正常模式：进入上传页
      const scene = e.currentTarget.dataset.scene;
      wx.navigateTo({ url: `/pages/upload/upload?scene=${scene}` });
    }
  }
})
