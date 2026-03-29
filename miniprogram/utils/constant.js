// miniprogram/utils/constant.js
/**
 * 场景定义
 * key: scene 参数值
 * label: 页面显示名称
 * desc: 场景描述
 */
const SCENES = {
  rental: {
    key: 'rental',
    label: '租房合同',
    icon: '🏠',
    desc: '适用于房东/租客签署的租赁协议'
  },
  employment: {
    key: 'employment',
    label: '入职/劳务',
    icon: '💼',
    desc: '适用于劳动合同、兼职协议'
  },
  xianyu: {
    key: 'xianyu',
    label: '闲鱼/搭子协议',
    icon: '🤝',
    desc: '适用于二手交易、合作协议'
  }
}

/**
 * 风险等级定义
 * level: 等级标识
 * color: 对应颜色
 * label: 显示文字
 */
const RISK_LEVELS = {
  high: {
    level: 'high',
    color: '#FF4D4F',
    label: '高风险',
    hint: '存在明显不利于您的条款，建议修改或拒绝签署'
  },
  medium: {
    level: 'medium',
    color: '#FAAD14',
    label: '中风险',
    hint: '存在模糊条款，建议与对方协商明确'
  },
  low: {
    level: 'low',
    color: '#52C41A',
    label: '低风险',
    hint: '条款基本合理，可放心签署'
  }
}

/**
 * 文件类型定义
 */
const FILE_TYPES = {
  PDF: 'pdf',
  WORD: 'word',
  IMAGE: 'image'
}

module.exports = {
  SCENES,
  RISK_LEVELS,
  FILE_TYPES
}
