// miniprogram/app.js
App({
  onLaunch: function () {
    if (!wx.cloud) {
      console.error('请使用 2.2.3 或以上的基础库以使用云能力');
    } else {
      wx.cloud.init({
        env: '', // 请确保您的云开发环境已开通
        traceUser: true,
      });
    }

    this.globalData = {
      isReview: true // 默认进入审核模式，增强安全性
    };
    
    this.checkReviewStatus();
  },

  // 获取审核模式状态
  checkReviewStatus: function() {
    const db = wx.cloud.database();
    // 假设您在 settings 集合中有一条 docId 为 global_config 的数据
    db.collection('settings').doc('global_config').get().then(res => {
      console.log('获取审核配置成功:', res.data.isReview);
      this.globalData.isReview = res.data.isReview;
      // 如果页面已经加载，通知页面刷新
      if (this.reviewReadyCallback) {
        this.reviewReadyCallback(res.data.isReview);
      }
    }).catch(err => {
      console.warn('获取配置失败，保持默认审核模式', err);
    });
  }
});
