// miniprogram/pages/report/report.js
Page({
  data: {
    result: {
      riskLevel: 'medium',
      riskScore: 50,
      originalText: '（暂无数据）',
      plainText: '（暂无数据）',
      suggestions: '（暂无数据）',
      counterSpeech: '（暂无数据）'
    }
  },

  onLoad(query) {
    if (query.result) {
      try {
        const result = JSON.parse(decodeURIComponent(query.result))
        this.setData({ result })
      } catch (e) {
        console.error('解析结果失败', e)
        wx.showToast({ title: '数据加载失败', icon: 'none' })
      }
    }
  }
})
