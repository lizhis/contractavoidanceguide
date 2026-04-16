// miniprogram/services/clauseClient.js
// 注意：实际项目中请将 token 放在云函数环境变量中，不要暴露在前端
const ADMIN_TOKEN = 'your-admin-token'  // 从安全角度建议通过云调用间接传递

function requestClauseAdmin({ action, data }) {
  return wx.cloud.callFunction({
    name: 'clauseAdmin',
    data: {
      action,
      data,
      token: ADMIN_TOKEN
    }
  }).then(res => {
    if (res.errMsg && res.errMsg.includes('fail')) {
      throw new Error(res.errMsg)
    }
    return res.result
  })
}

module.exports = { requestClauseAdmin }
