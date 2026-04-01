Component({
  properties: {
    level: {
      type: String,
      value: 'medium'
    }
  },

  data: {
    config: {
      color: '#FAAD14',
      label: '中风险',
      hint: '存在模糊条款'
    }
  },

  observers: {
    level(val) {
      const configs = {
        high: { color: '#FF4D4F', label: '高风险', hint: '建议仔细审查' },
        medium: { color: '#FAAD14', label: '中风险', hint: '建议协商明确' },
        low: { color: '#52C41A', label: '低风险', hint: '可放心签署' }
      }
      this.setData({ config: configs[val] || configs.medium })
    }
  }
})
