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
    },
    riskConfig: {
      color: '#FAAD14',
      label: '中风险',
      hint: '存在模糊条款'
    },
    riskIcon: '⚡',
    copied: false
  },

  onLoad() {
    // 从 Storage 读取审计结果
    wx.getStorage({
      key: 'auditResult',
      success: (res) => {
        const level = res.data.riskLevel
        const configs = {
          high: { color: '#FF4D4F', label: '高风险', hint: '存在明显不利于您的条款' },
          medium: { color: '#FAAD14', label: '中风险', hint: '存在模糊条款' },
          low: { color: '#52C41A', label: '低风险', hint: '条款基本合理' }
        }
        const icons = {
          high: '⚠️',
          medium: '⚡',
          low: '✅'
        }
        this.setData({
          result: res.data,
          riskConfig: configs[level] || configs.medium,
          riskIcon: icons[level] || icons.medium
        })
      },
      fail: () => {
        wx.showToast({ title: '数据加载失败', icon: 'none' })
      }
    })
  },

  onCopy() {
    wx.setClipboardData({
      data: this.data.result.counterSpeech,
      success: () => {
        this.setData({ copied: true })
        setTimeout(() => this.setData({ copied: false }), 2000)
      },
      fail: () => {
        wx.showToast({ title: '复制失败', icon: 'none' })
      }
    })
  }
})
