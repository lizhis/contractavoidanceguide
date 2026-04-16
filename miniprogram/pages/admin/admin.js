// miniprogram/pages/admin/admin.js
const { requestClauseAdmin } = require('../../services/clauseClient')

Page({
  data: {
    tab: 'candidates',
    list: [],
    stats: { pending: 0, approved: 0 },
    form: {
      clause_type: 'rental',
      risk_level: 'medium',
      clause_text: '',
      analysis: '',
      suggestions: '',
      counter_speech: ''
    }
  },

  onLoad() {
    this.loadList()
    this.loadStats()
  },

  switchTab(e) {
    const tab = e.currentTarget.dataset.tab
    this.setData({ tab })
    if (tab === 'candidates' || tab === 'approved') {
      this.loadList()
    }
  },

  loadList() {
    const collection = this.data.tab === 'candidates' ? 'clause_candidates' : 'contract_clauses'
    const status = this.data.tab === 'candidates' ? 0 : 1
    wx.showLoading()
    requestClauseAdmin({ action: 'listClauses', data: { collection, status } })
      .then(res => {
        wx.hideLoading()
        if (res.success) {
          this.setData({ list: res.data })
        }
      })
      .catch(() => wx.hideLoading())
  },

  loadStats() {
    Promise.all([
      requestClauseAdmin({ action: 'listClauses', data: { collection: 'clause_candidates', status: 0 } }),
      requestClauseAdmin({ action: 'listClauses', data: { collection: 'contract_clauses', status: 1 } })
    ]).then(([pending, approved]) => {
      this.setData({
        stats: {
          pending: pending.success ? pending.total : 0,
          approved: approved.success ? approved.total : 0
        }
      })
    })
  },

  approveClause(e) {
    const id = e.currentTarget.dataset.id
    const item = this.data.list.find(i => i._id === id)
    requestClauseAdmin({
      action: 'reviewClause',
      data: { id, approved: true, ...item }
    }).then(() => {
      wx.showToast({ title: '已通过' })
      this.loadList()
      this.loadStats()
    })
  },

  rejectClause(e) {
    const id = e.currentTarget.dataset.id
    wx.showModal({
      title: '确认拒绝',
      content: '确定要拒绝此条款吗？',
      success: res => {
        if (res.confirm) {
          requestClauseAdmin({ action: 'reviewClause', data: { id, approved: false } })
            .then(() => {
              wx.showToast({ title: '已拒绝' })
              this.loadList()
              this.loadStats()
            })
        }
      }
    })
  },

  deleteClause(e) {
    const id = e.currentTarget.dataset.id
    wx.showModal({
      title: '确认删除',
      content: '删除后该条款将不再参与 RAG 检索，确认删除？',
      success: res => {
        if (res.confirm) {
          requestClauseAdmin({ action: 'deleteClause', data: { id } })
            .then(() => {
              wx.showToast({ title: '已删除' })
              this.loadList()
              this.loadStats()
            })
        }
      }
    })
  },

  onTypeChange(e) {
    this.setData({ 'form.clause_type': e.detail.value })
  },

  onRiskChange(e) {
    this.setData({ 'form.risk_level': e.detail.value })
  },

  onTextInput(e) {
    const field = e.currentTarget.dataset.field
    this.setData({ [`form.${field}`]: e.detail.value })
  },

  submitClause() {
    const { clause_text } = this.data.form
    if (!clause_text) {
      return wx.showToast({ title: '请填写条款原文', icon: 'none' })
    }
    requestClauseAdmin({ action: 'addClause', data: this.data.form })
      .then(res => {
        if (res.success) {
          wx.showToast({ title: '添加成功' })
          this.setData({
            tab: 'approved',
            form: {
              clause_type: 'rental',
              risk_level: 'medium',
              clause_text: '',
              analysis: '',
              suggestions: '',
              counter_speech: ''
            }
          })
          this.loadList()
          this.loadStats()
        }
      })
  }
})
