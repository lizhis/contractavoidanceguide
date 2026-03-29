// cloudfunctions/contractAudit/index.js
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

/**
 * 合同 AI 审计云函数
 *
 * 输入: { fileID, fileType, scene, stream }
 * 输出: { riskLevel, riskScore, originalText, plainText, suggestions, counterSpeech }
 *
 * TODO: 接入真实 AI 引擎（Claude / 混元 / DeepSeek）
 *       当前返回 mock 数据用于全流程调试
 */
exports.main = async (event, context) => {
  const { fileID, fileType, scene } = event

  // === MOCK 数据，用于全流程调试 ===
  const mockResults = {
    rental: {
      riskLevel: 'high',
      riskScore: 78,
      originalText: '"承租方提前退租，押金不予退还，且需额外支付两个月租金作为违约金"',
      plainText: '这句话的意思是：如果你提前不租了，不但押金打水漂，还要再白给房东两个月房租。这是非常不公平的条款，正常情况下押金不退已足够弥补房东损失。',
      suggestions: '建议删除"额外支付两个月租金"条款，或将违约金限制在一个月租金以内。可参考：《民法典》第五百八十五条规定，违约金过分高于造成的损失的，当事人可以请求法院予以减少。',
      counterSpeech: '房东您好，关于违约金条款我认为有失公平。根据法律规定，押金已具有担保性质，再要求额外两个月租金属于重复惩罚。我建议将违约金修改为"除押金不予退还外，不额外收取其他费用"，这样双方都更合理。您看这样可以吗？'
    },
    employment: {
      riskLevel: 'medium',
      riskScore: 55,
      originalText: '"公司可根据业务需要调整员工工作地点，员工不得异议"',
      plainText: '这条的意思是：不管公司把你派到哪（北京、上海、拉萨），你都必须服从，不能说No。这给了公司随意调动员工的绝对权力。',
      suggestions: '建议增加限制条件，如"工作地点调整仅限于同城内，且需提前30日书面通知"或"调整后薪资不得降低"。过大的单方调岗权可能违反《劳动合同法》第35条关于变更劳动合同需双方协商的规定。',
      counterSpeech: 'HR您好，这条规定我认为过于宽泛。根据劳动合同法，工作地点属于劳动合同的必备条款，单方变更需要协商一致。我建议修改为"公司因业务需要调整工作地点时，应提前与员工协商，并提供合理补偿"，以保障双方权益。您觉得呢？'
    },
    xianyu: {
      riskLevel: 'low',
      riskScore: 25,
      originalText: '"买卖双方确认无误后，视为交易完成，买家不得以任何理由退款"',
      plainText: '这条看似严格，但实际上如果商品有重大质量问题或描述严重不符，消费者仍有权依据《消费者权益保护法》主张退货退款，不必受此条款约束。',
      suggestions: '条款整体尚可，但建议在交易前仔细核对商品实物与描述是否一致。可补充："若商品存在严重质量问题或与描述严重不符，买家有权在收到商品后7日内申请退款"。',
      counterSpeech: '卖家您好，虽然咱们的协议写了确认后不得退款，但如果商品确实有严重质量问题或者和描述差太多，根据消费者保护法我还是有权利要求退款的。这是法律保障的权益，不是咱们协议能完全排除的。您看这种情况能不能协商处理？'
    }
  }

  return mockResults[scene] || mockResults.rental
}