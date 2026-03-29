// miniprogram/components/risk-badge/index.js
const { RISK_LEVELS } = require('../../utils/constant')

Component({
  properties: {
    level: {
      type: String,
      value: 'medium'
    }
  },

  data: {
    config: {}
  },

  observers: {
    level(val) {
      this.setData({ config: RISK_LEVELS[val] || RISK_LEVELS.medium })
    }
  }
})
