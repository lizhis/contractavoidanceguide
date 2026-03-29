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
    config: RISK_LEVELS.medium  // initialize with default, avoids observer timing issue
  },

  observers: {
    level(val) {
      this.setData({ config: RISK_LEVELS[val] || RISK_LEVELS.medium })
    }
  }
})
