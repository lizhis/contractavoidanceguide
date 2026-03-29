# 合同避坑指南 - 实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 从零初始化一个微信小程序项目，包含首页入口、上传页、报告页，以及预留 AI 接口的云函数。

**Architecture:** 原生 WXML/WXSS 前端 + 微信云开发后端，AI 接口抽象预留。前端通过 wx.cloud.callFunction 调用云函数，云函数返回结构化的审计结果。

**Tech Stack:** 微信小程序（原生）、微信云开发 CloudBase

---

## 文件清单

```
miniprogram/
├── app.js                          # [新建] 应用入口
├── app.json                        # [新建] 全局配置（pages + cloud函数）
├── app.wxss                        # [新建] 全局样式
├── pages/
│   ├── index/
│   │   ├── index.wxml              # [新建]
│   │   ├── index.wxss              # [新建]
│   │   └── index.js                # [新建]
│   ├── upload/
│   │   ├── upload.wxml             # [新建]
│   │   ├── upload.wxss             # [新建]
│   │   └── upload.js               # [新建]
│   └── report/
│       ├── report.wxml             # [新建]
│       ├── report.wxss             # [新建]
│       └── report.js               # [新建]
├── components/
│   ├── risk-badge/
│   │   ├── index.wxml              # [新建]
│   │   ├── index.wxss              # [新建]
│   │   └── index.js                # [新建]
│   ├── analysis-card/
│   │   ├── index.wxml              # [新建]
│   │   ├── index.wxss              # [新建]
│   │   └── index.js                # [新建]
│   └── copy-button/
│       ├── index.wxml              # [新建]
│       ├── index.wxss              # [新建]
│       └── index.js                # [新建]
├── services/
│   ├── ai-client.js                # [新建] AI 接口抽象层
│   └── upload.js                   # [新建] 文件上传封装
└── utils/
    └── constant.js                 # [新建] 场景和风险等级常量

cloudfunctions/
└── contractAudit/
    ├── index.js                    # [新建] 云函数入口（预留AI接口）
    └── package.json                # [新建]
```

---

## Task 1: 初始化小程序项目 + 全局配置

**Files:**
- Create: `miniprogram/app.js`
- Create: `miniprogram/app.json`
- Create: `miniprogram/app.wxss`

- [ ] **Step 1: 创建 app.js**

```javascript
// miniprogram/app.js
App({
  globalData: {
    // 全局数据
  }
})
```

- [ ] **Step 2: 创建 app.json**

```json
{
  "pages": [
    "pages/index/index",
    "pages/upload/upload",
    "pages/report/report"
  ],
  "requiredBackgroundModes": [],
  "cloud": true,
  "permission": {}
}
```

- [ ] **Step 3: 创建 app.wxss**

```css
/* miniprogram/app.wxss */
/* 全局公共样式，后续页面会自动继承 */
page {
  background-color: #f5f5f5;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
}
```

- [ ] **Step 4: Commit**

```bash
git add miniprogram/app.js miniprogram/app.json miniprogram/app.wxss
git commit -m "feat: 初始化小程序项目结构和全局配置"
```

---

## Task 2: 创建 utils/constant.js 工具文件

**Files:**
- Create: `miniprogram/utils/constant.js`

- [ ] **Step 1: 创建 constant.js**

```javascript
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
```

- [ ] **Step 2: Commit**

```bash
git add miniprogram/utils/constant.js
git commit -m "feat: 添加场景和风险等级常量定义"
```

---

## Task 3: 创建 services/ai-client.js

**Files:**
- Create: `miniprogram/services/ai-client.js`

- [ ] **Step 1: 创建 ai-client.js**

```javascript
// miniprogram/services/ai-client.js
const { SCENES } = require('../utils/constant')

/**
 * AI 审计接口抽象层
 * 预留接口，具体 AI 引擎（Claude/混元/DeepSeek）后续可替换此处
 *
 * @param {Object} params - 输入参数
 * @param {string} params.fileID - 云存储文件 ID
 * @param {string} params.fileType - 文件类型: 'pdf' | 'word' | 'image'
 * @param {string} params.scene - 场景: 'rental' | 'employment' | 'xianyu'
 * @param {boolean} params.stream - 是否流式输出（预留）
 * @returns {Promise<Object>} 审计结果
 */
function requestContractAudit({ fileID, fileType, scene, stream = false }) {
  return wx.cloud.callFunction({
    name: 'contractAudit',
    data: {
      fileID,
      fileType,
      scene,
      stream
    }
  }).then(res => {
    if (res.errMsg) {
      throw new Error(res.errMsg)
    }
    return res.result
  })
}

module.exports = {
  requestContractAudit
}
```

- [ ] **Step 2: 创建 upload.js 服务**

```javascript
// miniprogram/services/upload.js
const { FILE_TYPES } = require('../utils/constant')

/**
 * 上传文件到云存储
 * @param {string} tempFilePath - 临时文件路径
 * @returns {Promise<string>} 云存储文件 ID
 */
function uploadToCloud(tempFilePath) {
  const ext = tempFilePath.split('.').pop().toLowerCase()
  const cloudPath = `contracts/${Date.now()}.${ext}`

  return wx.cloud.uploadFile({
    cloudPath,
    filePath: tempFilePath
  }).then(res => {
    return res.fileID
  })
}

/**
 * 从聊天记录选择文件（PDF/Word）
 * @returns {Promise<Object>} { tempFilePath, fileType }
 */
function chooseFromMessage() {
  return new Promise((resolve, reject) => {
    wx.chooseMessageFile({
      count: 1,
      type: 'file',
      extension: ['pdf', 'doc', 'docx'],
      success: res => {
        const tempFilePath = res.tempFiles[0].path
        const ext = tempFilePath.split('.').pop().toLowerCase()
        let fileType = FILE_TYPES.PDF
        if (ext === 'doc' || ext === 'docx') {
          fileType = FILE_TYPES.WORD
        }
        resolve({ tempFilePath, fileType })
      },
      fail: reject
    })
  })
}

/**
 * 从相册/拍照选择图片
 * @returns {Promise<Object>} { tempFilePath, fileType }
 */
function chooseFromMedia() {
  return new Promise((resolve, reject) => {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      success: res => {
        const tempFilePath = res.tempFiles[0].tempFilePath
        resolve({ tempFilePath, fileType: FILE_TYPES.IMAGE })
      },
      fail: reject
    })
  })
}

module.exports = {
  uploadToCloud,
  chooseFromMessage,
  chooseFromMedia
}
```

- [ ] **Step 3: Commit**

```bash
git add miniprogram/services/ai-client.js miniprogram/services/upload.js
git commit -m "feat: 添加AI接口抽象层和文件上传服务"
```

---

## Task 4: 创建 pages/index 首页

**Files:**
- Create: `miniprogram/pages/index/index.wxml`
- Create: `miniprogram/pages/index/index.wxss`
- Create: `miniprogram/pages/index/index.js`

- [ ] **Step 1: 创建 index.wxml**

```xml
<!-- miniprogram/pages/index/index.wxml -->
<view class="container">
  <!-- 页面标题 -->
  <view class="header">
    <text class="title">合同避坑指南</text>
    <text class="subtitle">AI 帮你看懂合同里的那些"坑"</text>
  </view>

  <!-- 功能入口卡片 -->
  <view class="card-list">
    <view
      class="card"
      wx:for="{{sceneList}}"
      wx:key="key"
      bindtap="onCardTap"
      data-scene="{{item.key}}"
    >
      <text class="card-icon">{{item.icon}}</text>
      <view class="card-content">
        <text class="card-title">{{item.label}}</text>
        <text class="card-desc">{{item.desc}}</text>
      </view>
      <text class="card-arrow">›</text>
    </view>
  </view>

  <!-- 底部说明 -->
  <view class="footer">
    <text class="footer-text">上传合同，AI 将为您深度解读</text>
  </view>
</view>
```

- [ ] **Step 2: 创建 index.wxss**

```wxss
/* miniprogram/pages/index/index.wxss */
.container {
  padding: 40rpx 32rpx;
  min-height: 100vh;
  box-sizing: border-box;
  background: linear-gradient(180deg, #e8f4ff 0%, #f5f5f5 100%);
}

.header {
  display: flex;
  flex-direction: column;
  align-items: center;
  margin-bottom: 60rpx;
  padding-top: 40rpx;
}

.title {
  font-size: 48rpx;
  font-weight: 600;
  color: #1a1a1a;
  margin-bottom: 16rpx;
}

.subtitle {
  font-size: 28rpx;
  color: #666;
}

.card-list {
  display: flex;
  flex-direction: column;
  gap: 24rpx;
}

.card {
  display: flex;
  align-items: center;
  background: #fff;
  border-radius: 16rpx;
  padding: 32rpx;
  box-shadow: 0 2rpx 12rpx rgba(0, 0, 0, 0.06);
  transition: transform 0.2s;
}

.card:active {
  transform: scale(0.98);
}

.card-icon {
  font-size: 56rpx;
  margin-right: 24rpx;
}

.card-content {
  flex: 1;
}

.card-title {
  display: block;
  font-size: 32rpx;
  font-weight: 600;
  color: #1a1a1a;
  margin-bottom: 8rpx;
}

.card-desc {
  display: block;
  font-size: 26rpx;
  color: #888;
}

.card-arrow {
  font-size: 40rpx;
  color: #ccc;
}

.footer {
  margin-top: 60rpx;
  text-align: center;
}

.footer-text {
  font-size: 24rpx;
  color: #aaa;
}
```

- [ ] **Step 3: 创建 index.js**

```javascript
// miniprogram/pages/index/index.js
const { SCENES } = require('../../utils/constant')

Page({
  data: {
    // 将 SCENES 对象转换为数组供 wxml 遍历
    sceneList: Object.values(SCENES)
  },

  /**
   * 卡片点击事件，跳转到上传页
   * @param {Object} e - 事件对象
   */
  onCardTap(e) {
    const scene = e.currentTarget.dataset.scene
    wx.navigateTo({
      url: `/pages/upload/upload?scene=${scene}`
    })
  }
})
```

- [ ] **Step 4: Commit**

```bash
git add miniprogram/pages/index/
git commit -m "feat: 实现首页三个场景入口卡片"
```

---

## Task 5: 创建 pages/upload 上传页

**Files:**
- Create: `miniprogram/pages/upload/upload.wxml`
- Create: `miniprogram/pages/upload/upload.wxss`
- Create: `miniprogram/pages/upload/upload.js`

- [ ] **Step 1: 创建 upload.wxml**

```xml
<!-- miniprogram/pages/upload/upload.wxml -->
<view class="container">
  <!-- 顶部场景信息 -->
  <view class="scene-header">
    <text class="scene-icon">{{sceneInfo.icon}}</text>
    <view class="scene-text">
      <text class="scene-label">{{sceneInfo.label}}</text>
      <text class="scene-desc">{{sceneInfo.desc}}</text>
    </view>
  </view>

  <!-- 上传区域 -->
  <view class="upload-area" bindtap="onUploadTap">
    <view class="upload-box {{hasFile ? 'has-file' : ''}}">
      <text class="upload-icon">{{hasFile ? '✓' : '↑'}}</text>
      <text class="upload-text">{{uploadTip}}</text>
    </view>
  </view>

  <!-- 上传方式按钮组 -->
  <view class="upload-actions">
    <button
      class="btn {{uploadType === 'message' ? 'active' : ''}}"
      bindtap="onChooseFromMessage"
    >📎 从聊天选择</button>
    <button
      class="btn {{uploadType === 'media' ? 'active' : ''}}"
      bindtap="onChooseFromMedia"
    >📷 拍照/相册</button>
  </view>

  <!-- 提交按钮 -->
  <button
    class="submit-btn"
    bindtap="onSubmit"
    disabled="{{!hasFile || loading}}"
  >
    {{loading ? '分析中...' : '开始 AI 审计'}}
  </button>

  <!-- Loading 遮罩 -->
  <view class="loading-mask" wx:if="{{loading}}">
    <view class="loading-box">
      <text class="loading-text">AI 正在分析合同，请稍候...</text>
    </view>
  </view>
</view>
```

- [ ] **Step 2: 创建 upload.wxss**

```wxss
/* miniprogram/pages/upload/upload.wxss */
.container {
  padding: 40rpx 32rpx;
  min-height: 100vh;
  box-sizing: border-box;
  background: #f5f5f5;
}

.scene-header {
  display: flex;
  align-items: center;
  background: #fff;
  border-radius: 16rpx;
  padding: 32rpx;
  margin-bottom: 40rpx;
  box-shadow: 0 2rpx 8rpx rgba(0,0,0,0.04);
}

.scene-icon {
  font-size: 64rpx;
  margin-right: 24rpx;
}

.scene-text {
  display: flex;
  flex-direction: column;
}

.scene-label {
  font-size: 36rpx;
  font-weight: 600;
  color: #1a1a1a;
  margin-bottom: 8rpx;
}

.scene-desc {
  font-size: 26rpx;
  color: #888;
}

.upload-area {
  margin-bottom: 32rpx;
}

.upload-box {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 300rpx;
  border: 2rpx dashed #ccc;
  border-radius: 16rpx;
  background: #fff;
  transition: border-color 0.2s;
}

.upload-box.has-file {
  border-color: #52C41A;
  border-style: solid;
}

.upload-icon {
  font-size: 80rpx;
  color: #ccc;
  margin-bottom: 16rpx;
}

.upload-text {
  font-size: 28rpx;
  color: #888;
}

.upload-actions {
  display: flex;
  gap: 24rpx;
  margin-bottom: 40rpx;
}

.btn {
  flex: 1;
  height: 88rpx;
  line-height: 88rpx;
  background: #fff;
  border: 2rpx solid #e5e5e5;
  border-radius: 12rpx;
  font-size: 28rpx;
  color: #666;
}

.btn.active {
  background: #e8f4ff;
  border-color: #1890ff;
  color: #1890ff;
}

.submit-btn {
  height: 96rpx;
  line-height: 96rpx;
  background: linear-gradient(135deg, #1890ff, #096dd9);
  color: #fff;
  font-size: 32rpx;
  font-weight: 600;
  border-radius: 48rpx;
  border: none;
}

.submit-btn[disabled] {
  background: #ccc;
}

.loading-mask {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0,0,0,0.5);
  display: flex;
  align-items: center;
  justify-content: center;
}

.loading-box {
  background: #fff;
  border-radius: 16rpx;
  padding: 48rpx 64rpx;
}

.loading-text {
  font-size: 28rpx;
  color: #333;
}
```

- [ ] **Step 3: 创建 upload.js**

```javascript
// miniprogram/pages/upload/upload.js
const { SCENES } = require('../../utils/constant')
const { chooseFromMessage, chooseFromMedia, uploadToCloud } = require('../../services/upload')
const { requestContractAudit } = require('../../services/ai-client')

Page({
  data: {
    scene: '',          // 场景 key
    sceneInfo: {},      // 场景详情对象
    hasFile: false,      // 是否已选择文件
    fileType: '',       // 文件类型
    tempFilePath: '',    // 临时文件路径
    uploadTip: '点击上传合同文件',
    uploadType: 'message',  // 当前上传方式
    loading: false
  },

  onLoad(query) {
    const scene = query.scene || 'rental'
    this.setData({
      scene,
      sceneInfo: SCENES[scene] || SCENES.rental
    })
  },

  /**
   * 上传区域点击（默认触发聊天选择）
   */
  onUploadTap() {
    if (this.data.uploadType === 'message') {
      this.onChooseFromMessage()
    } else {
      this.onChooseFromMedia()
    }
  },

  /**
   * 从聊天记录选择文件
   */
  onChooseFromMessage() {
    this.setData({ uploadType: 'message' })
    chooseFromMessage()
      .then(({ tempFilePath, fileType }) => {
        this.setData({
          hasFile: true,
          tempFilePath,
          fileType,
          uploadTip: '已选择文件: ' + tempFilePath.split('/').pop()
        })
      })
      .catch(err => {
        if (err.errMsg !== 'chooseMessageFile:fail cancel') {
          wx.showToast({ title: '选择失败', icon: 'none' })
        }
      })
  },

  /**
   * 从相册/拍照选择
   */
  onChooseFromMedia() {
    this.setData({ uploadType: 'media' })
    chooseFromMedia()
      .then(({ tempFilePath, fileType }) => {
        this.setData({
          hasFile: true,
          tempFilePath,
          fileType,
          uploadTip: '已选择图片: ' + tempFilePath.split('/').pop()
        })
      })
      .catch(err => {
        if (err.errMsg !== 'chooseMedia:fail cancel') {
          wx.showToast({ title: '选择失败', icon: 'none' })
        }
      })
  },

  /**
   * 提交审核
   */
  onSubmit() {
    if (!this.data.hasFile || this.data.loading) return

    this.setData({ loading: true })

    // 1. 上传到云存储
    uploadToCloud(this.data.tempFilePath)
      .then(fileID => {
        // 2. 调用 AI 审计云函数
        return requestContractAudit({
          fileID,
          fileType: this.data.fileType,
          scene: this.data.scene,
          stream: false
        })
      })
      .then(result => {
        // 3. 跳转到报告页，传递结果
        wx.navigateTo({
          url: `/pages/report/report?result=${encodeURIComponent(JSON.stringify(result))}`
        })
      })
      .catch(err => {
        console.error('审核失败', err)
        wx.showToast({ title: '审核失败，请重试', icon: 'none' })
        this.setData({ loading: false })
      })
  }
})
```

- [ ] **Step 4: Commit**

```bash
git add miniprogram/pages/upload/
git commit -m "feat: 实现上传页，支持聊天选择和拍照/相册两种上传方式"
```

---

## Task 6: 创建 components 公共组件

**Files:**
- Create: `miniprogram/components/risk-badge/index.wxml`
- Create: `miniprogram/components/risk-badge/index.wxss`
- Create: `miniprogram/components/risk-badge/index.js`
- Create: `miniprogram/components/analysis-card/index.wxml`
- Create: `miniprogram/components/analysis-card/index.wxss`
- Create: `miniprogram/components/analysis-card/index.js`
- Create: `miniprogram/components/copy-button/index.wxml`
- Create: `miniprogram/components/copy-button/index.wxss`
- Create: `miniprogram/components/copy-button/index.js`

- [ ] **Step 1: risk-badge 组件**

```xml
<!-- miniprogram/components/risk-badge/index.wxml -->
<view class="risk-badge" style="background: {{config.color}};">
  <text class="risk-icon">{{level === 'high' ? '⚠️' : level === 'medium' ? '⚡' : '✅'}}</text>
  <text class="risk-label">{{config.label}}</text>
  <text class="risk-hint">{{config.hint}}</text>
</view>
```

```wxss
/* miniprogram/components/risk-badge/index.wxss */
.risk-badge {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 40rpx 32rpx;
  border-radius: 16rpx;
}

.risk-icon {
  font-size: 64rpx;
  margin-bottom: 16rpx;
}

.risk-label {
  font-size: 40rpx;
  font-weight: 700;
  color: #fff;
  margin-bottom: 12rpx;
}

.risk-hint {
  font-size: 26rpx;
  color: rgba(255,255,255,0.85);
  text-align: center;
}
```

```javascript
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
```

- [ ] **Step 2: analysis-card 组件**

```xml
<!-- miniprogram/components/analysis-card/index.wxml -->
<view class="analysis-card">
  <view class="card-header">
    <text class="card-icon">{{icon}}</text>
    <text class="card-title">{{title}}</text>
  </view>
  <view class="card-body">
    <text class="card-content">{{content}}</text>
  </view>
</view>
```

```wxss
/* miniprogram/components/analysis-card/index.wxss */
.analysis-card {
  background: #fff;
  border-radius: 12rpx;
  padding: 28rpx;
  margin-bottom: 24rpx;
  box-shadow: 0 2rpx 8rpx rgba(0,0,0,0.04);
}

.card-header {
  display: flex;
  align-items: center;
  margin-bottom: 16rpx;
}

.card-icon {
  font-size: 36rpx;
  margin-right: 12rpx;
}

.card-title {
  font-size: 30rpx;
  font-weight: 600;
  color: #1a1a1a;
}

.card-body {
  padding-left: 48rpx;
}

.card-content {
  font-size: 28rpx;
  color: #444;
  line-height: 1.6;
}
```

```javascript
// miniprogram/components/analysis-card/index.js
Component({
  properties: {
    icon: { type: String, value: '📄' },
    title: { type: String, value: '' },
    content: { type: String, value: '' }
  }
})
```

- [ ] **Step 3: copy-button 组件**

```xml
<!-- miniprogram/components/copy-button/index.wxml -->
<view class="copy-section">
  <view class="copy-header">
    <text class="copy-icon">🗣️</text>
    <text class="copy-title">反击话术</text>
  </view>
  <view class="copy-body">
    <text class="copy-text">{{text}}</text>
  </view>
  <button class="copy-btn" bindtap="onCopy" data-text="{{text}}">
    {{copied ? '已复制 ✓' : '复制话术'}}
  </button>
</view>
```

```wxss
/* miniprogram/components/copy-button/index.wxss */
.copy-section {
  background: #fff;
  border-radius: 16rpx;
  padding: 32rpx;
  margin-top: 24rpx;
}

.copy-header {
  display: flex;
  align-items: center;
  margin-bottom: 20rpx;
}

.copy-icon {
  font-size: 36rpx;
  margin-right: 12rpx;
}

.copy-title {
  font-size: 30rpx;
  font-weight: 600;
  color: #1a1a1a;
}

.copy-body {
  background: #f9f9f9;
  border-radius: 8rpx;
  padding: 24rpx;
  margin-bottom: 24rpx;
}

.copy-text {
  font-size: 28rpx;
  color: #333;
  line-height: 1.7;
}

.copy-btn {
  height: 88rpx;
  line-height: 88rpx;
  background: linear-gradient(135deg, #52C41A, #389E0D);
  color: #fff;
  font-size: 30rpx;
  font-weight: 600;
  border-radius: 44rpx;
  border: none;
}

.copy-btn[disabled] {
  background: #ccc;
}
```

```javascript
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
        }
      })
    }
  }
})
```

- [ ] **Step 4: Commit**

```bash
git add miniprogram/components/
git commit -m "feat: 添加 risk-badge、analysis-card、copy-button 三个公共组件"
```

---

## Task 7: 创建 pages/report 报告页

**Files:**
- Create: `miniprogram/pages/report/report.wxml`
- Create: `miniprogram/pages/report/report.wxss`
- Create: `miniprogram/pages/report/report.js`

- [ ] **Step 1: 创建 report.wxml**

```xml
<!-- miniprogram/pages/report/report.wxml -->
<view class="container">
  <!-- 顶部风险评级 -->
  <risk-badge level="{{result.riskLevel}}" />

  <!-- 三个解读卡片 -->
  <view class="cards-section">
    <analysis-card
      icon="📄"
      title="原文对照"
      content="{{result.originalText}}"
    />
    <analysis-card
      icon="💬"
      title="大白话翻译"
      content="{{result.plainText}}"
    />
    <analysis-card
      icon="⚠️"
      title="避坑建议"
      content="{{result.suggestions}}"
    />
  </view>

  <!-- 底部反击话术 -->
  <copy-button text="{{result.counterSpeech}}" />
</view>
```

- [ ] **Step 2: 创建 report.wxss**

```wxss
/* miniprogram/pages/report/report.wxss */
.container {
  padding: 32rpx 32rpx 120rpx;
  min-height: 100vh;
  box-sizing: border-box;
  background: #f5f5f5;
}

.cards-section {
  margin-top: 24rpx;
}
```

- [ ] **Step 3: 创建 report.js**

```javascript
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
    }
  },

  onLoad(query) {
    if (query.result) {
      try {
        const result = JSON.parse(decodeURIComponent(query.result))
        this.setData({ result })
      } catch (e) {
        console.error('解析结果失败', e)
      }
    }
  }
})
```

- [ ] **Step 4: Commit**

```bash
git add miniprogram/pages/report/
git commit -m "feat: 实现报告页，展示风险评级、解读卡片和话术复制"
```

---

## Task 8: 创建 cloudfunctions/contractAudit 云函数

**Files:**
- Create: `cloudfunctions/contractAudit/index.js`
- Create: `cloudfunctions/contractAudit/package.json`

- [ ] **Step 1: 创建 package.json**

```json
{
  "name": "contractAudit",
  "version": "1.0.0",
  "description": "合同 AI 审计云函数",
  "main": "index.js"
}
```

- [ ] **Step 2: 创建 index.js（预留 AI 接口，返回 mock 数据）**

```javascript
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

  // TODO: 1. 通过 fileID 下载合同文件内容
  // TODO: 2. 根据 fileType 调用不同的解析方式（PDF/Word/图片 OCR）
  // TODO: 3. 将合同文本发送给 AI 引擎分析
  // TODO: 4. 解析 AI 返回结果，映射到标准输出结构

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
```

- [ ] **Step 3: Commit**

```bash
git add cloudfunctions/contractAudit/
git commit -m "feat: 添加 contractAudit 云函数（预留AI接口，mock数据）"
```

---

## 自检清单

**Spec 覆盖检查：**
- [x] 首页三个入口卡片 - Task 4
- [x] 上传页两种上传方式 - Task 5
- [x] AI 接口 requestContractAudit 预留 - Task 3
- [x] 报告页风险评级 + 三个卡片 + 复制按钮 - Task 6 + Task 7
- [x] risk-badge / analysis-card / copy-button 组件 - Task 6
- [x] 云函数 contractAudit mock 数据 - Task 8
- [x] 工具常量 SCENES / RISK_LEVELS - Task 2

**类型一致性检查：**
- `requestContractAudit` 输入字段：fileID, fileType, scene, stream ✅
- 云函数输出字段：riskLevel, riskScore, originalText, plainText, suggestions, counterSpeech ✅
- RISK_LEVELS 包含 high/medium/low 三级，颜色分别为 #FF4D4F / #FAAD14 / #52C41A ✅

**Placeholder 检查：**
- 所有 TODO 均在云函数中标注（接入真实 AI），不影响当前流程
- 无 TBD / 空实现 / 未定义函数引用

---

## 后续工作（不在本计划范围内）

1. 在微信开发者工具中创建项目，关联 AppID 和云开发环境
2. 部署 cloudfunctions/contractAudit 云函数到 CloudBase
3. 接入真实 AI 引擎替换 mock 数据
4. 添加流式输出支持（ SSE / WebSocket）
