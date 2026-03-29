// miniprogram/components/copy-button/index.js
Component({
  properties: {
    text: { type: String, value: '' }
  },

  data: {
    copied: false
  },

  methods: {
    onCopy(e) {
      wx.setClipboardData({
        data: e.currentTarget.dataset.text,
        success: () => {
          this.setData({ copied: true })
          setTimeout(() => this.setData({ copied: false }), 2000)
        },
        fail: () => {
          wx.showToast({ title: '复制失败', icon: 'none' })
        }
      })
    }
  }
})
