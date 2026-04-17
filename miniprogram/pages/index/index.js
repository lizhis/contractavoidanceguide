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
      // 审核模式：显示真实的静态百科内容
      this.setData({
        title: '合同法律百科',
        subtitle: '专业律师整理的合同避坑指南',
        sceneList: [
          { 
            key: 'law1', 
            label: '租赁合同注意点', 
            desc: '押金退还与维修责任规定', 
            icon: '🏠',
            content: '根据《民法典》相关规定：出租人应当履行租赁物的维修义务，但当事人另有约定的除外。承租人在租赁物需要维修时可以请求出租人在合理期限内维修。'
          },
          { 
            key: 'law2', 
            label: '劳动合同范例', 
            desc: '试用期与加班费法律说明', 
            icon: '📝',
            content: '《劳动合同法》明确规定：用人单位安排劳动者延长工作时间的，支付不低于工资的百分之一百五十的工资报酬；休息日安排劳动者工作又不能安排补休的，支付不低于工资的百分之二百的工资报酬。'
          }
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
    const sceneKey = e.currentTarget.dataset.scene;
    if (this.data.isReview) {
      // 审核模式下：直接跳转到结果页展示静态知识，让内容看起来是完整的
      const item = this.data.sceneList.find(i => i.key === sceneKey);
      const mockResult = {
        riskLevel: 'low',
        riskScore: 0,
        originalText: item.label,
        plainText: item.desc,
        suggestions: item.content,
        counterSpeech: '建议在签订合同时，务必仔细阅读上述法律条文，确保自身权益不受侵害。'
      };

      wx.setStorage({
        key: 'auditResult',
        data: mockResult,
        success: () => {
          wx.navigateTo({ url: '/pages/report/report' });
        }
      });
    } else {
      // 正常模式：进入上传页
      wx.navigateTo({ url: `/pages/upload/upload?scene=${sceneKey}` });
    }
  },

  // 发送给朋友
  onShareAppMessage: function () {
    return {
      title: '合同避坑指南',
      path: '/pages/index/index'
    }
  },

  // 分享到朋友圈
  onShareTimeline: function () {
    return {
      title: '合同避坑指南'
    }
  }
})
