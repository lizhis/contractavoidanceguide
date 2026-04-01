# 安全检查功能实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在云函数中集成微信安全检查接口，对图片、合同文本、AI 结果进行敏感词过滤，违规时返回结构化错误信息给前端弹窗提示。

**Architecture:** 安全检查全部在云函数 `contractAudit` 中执行，通过微信 `security.msgSecCheck` 和 `security.mediaCheckAsync` API 检测图片和文本安全。

**Tech Stack:** 微信云开发、wx-server-sdk、axios

---

## 文件清单

```
cloudfunctions/contractAudit/
├── index.js          # 修改：增加安全检查节点
├── security.js       # 新建：安全检查函数
└── package.json     # 修改：添加依赖

miniprogram/pages/upload/
└── upload.js        # 修改：增加安全错误弹窗处理
```

---

## Task 1: 创建 security.js 安全检查模块

**Files:**
- Create: `cloudfunctions/contractAudit/security.js`

- [ ] **Step 1: 编写 security.js**

```javascript
// cloudfunctions/contractAudit/security.js

/**
 * 微信安全检查错误码映射
 */
const ERROR_CODE_MAP = {
  87014: { message: '内容包含敏感信息', suggestion: '请修改后重新上传' },
  86001: { message: '涉嫌广告内容', suggestion: '请删除广告相关内容' },
  86002: { message: '涉嫌欺诈内容', suggestion: '请确保内容真实合法' },
  86003: { message: '涉嫌钓鱼内容', suggestion: '请确保内容安全可信' },
  86004: { message: '涉嫌暴力恐怖内容', suggestion: '请删除暴力恐怖相关内容' },
  86005: { message: '涉嫌毒品相关', suggestion: '请删除相关违法内容' },
  86006: { message: '涉嫌赌博内容', suggestion: '请删除赌博相关内容' },
}

/**
 * 图片安全检查
 * @param {Buffer} buffer - 文件 buffer
 * @param {string} openid - 用户 openid
 * @param {string} appid - 小程序 appid
 * @returns {Promise<null>} 检查通过返回 null
 * @throws {Object} 检查不通过返回错误对象
 */
async function checkImageSecurity(buffer, openid, appid) {
  console.log('开始图片安全检查...')

  try {
    const result = await cloud.openapi.security.mediaCheckAsync({
      openid,
      appid,
      version: 1,
      buffer
    })

    console.log('mediaCheckAsync 返回:', JSON.stringify(result))

    // 返回值结构: { errMsg, trace_id }
    if (result.trace_id) {
      console.log('图片安全检查异步任务已提交, trace_id:', result.trace_id)
      // 异步模式：微信会回调通知结果
      // 此处暂时直接通过，实际生产环境应等待回调
      return null
    }

    return null
  } catch (err) {
    console.error('图片安全检查失败:', err)

    // 根据错误码映射错误信息
    const code = err.code || err.errCode || 87014
    const mapped = ERROR_CODE_MAP[code] || {
      message: '图片内容存在安全风险',
      suggestion: '请更换图片后重试'
    }

    throw createSecurityError('image', mapped.message, mapped.suggestion)
  }
}

/**
 * 文本安全检查
 * @param {string} text - 待检查文本
 * @param {number} openid - 用户 openid
 * @param {number} appid - 小程序 appid
 * @returns {Promise<null>} 检查通过返回 null
 * @throws {Object} 检查不通过返回错误对象
 */
async function checkTextSecurity(text, openid, appid) {
  console.log('开始文本安全检查...')
  console.log('文本长度:', text ? text.length : 0)

  if (!text || text.length < 1) {
    return null // 空文本跳过检查
  }

  try {
    const result = await cloud.openapi.security.msgSecCheck({
      openid,
      appid,
      version: 1,
      content: text.substring(0, 500) // 限制检查长度
    })

    console.log('msgSecCheck 返回:', JSON.stringify(result))

    return null
  } catch (err) {
    console.error('文本安全检查失败:', err)

    const code = err.code || err.errCode || 87014
    const mapped = ERROR_CODE_MAP[code] || {
      message: '文本内容存在安全风险',
      suggestion: '请修改后重新提交'
    }

    throw createSecurityError('text', mapped.message, mapped.suggestion)
  }
}

/**
 * 构造安全错误返回对象
 * @param {string} type - 错误类型: 'image' | 'text' | 'ai_result'
 * @param {string} message - 错误信息
 * @param {string} suggestion - 建议
 * @returns {Object} 错误对象
 */
function createSecurityError(type, message, suggestion) {
  return {
    error: true,
    errorType: type,
    errorMessage: message,
    suggestion: suggestion
  }
}

module.exports = {
  checkImageSecurity,
  checkTextSecurity,
  createSecurityError
}
```

- [ ] **Step 2: Commit**

```bash
git add cloudfunctions/contractAudit/security.js
git commit -m "feat: 添加 security.js 安全检查模块"
```

---

## Task 2: 修改 index.js 主函数，增加安全检查节点

**Files:**
- Modify: `cloudfunctions/contractAudit/index.js`

- [ ] **Step 1: 在文件顶部引入 security.js**

```javascript
// cloudfunctions/contractAudit/index.js
const cloud = require('wx-server-sdk')
const axios = require('axios')
const { checkImageSecurity, checkTextSecurity, createSecurityError } = require('./security')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
```

- [ ] **Step 2: 修改主函数，增加图片安全检查（文件类型判断后）**

找到代码（约第 46-62 行）：
```javascript
    // === 2. 解析文本 ===
    let contractText = ''

    if (fileType === 'pdf') {
```

在这之前插入图片安全检查：
```javascript
    // === 2. 图片文件安全检查 ===
    let contractText = ''
    if (fileType === 'image') {
      console.log('执行图片安全检查...')
      try {
        await checkImageSecurity(buffer, event.userInfo.openId, event.mpAppId)
        console.log('图片安全检查通过')
      } catch (err) {
        console.error('图片安全检查未通过:', err)
        return err // 直接返回错误对象
      }
      // 图片暂不提取文字（OCR 后续迭代）
      contractText = ''
    } else if (fileType === 'pdf') {
```

- [ ] **Step 3: 修改 PDF 解析后增加文本安全检查**

找到（约第 49-52 行）：
```javascript
    if (fileType === 'pdf') {
      console.log('解析 PDF 文件...')
      contractText = parsePDF(buffer)
      console.log('PDF 解析完成，文字长度:', contractText.length)
    }
```

修改为：
```javascript
    if (fileType === 'pdf') {
      console.log('解析 PDF 文件...')
      contractText = parsePDF(buffer)
      console.log('PDF 解析完成，文字长度:', contractText.length)

      // PDF 文本安全检查
      if (contractText && contractText.length > 0) {
        try {
          await checkTextSecurity(contractText, event.userInfo.openId, event.mpAppId)
          console.log('PDF 文本安全检查通过')
        } catch (err) {
          console.error('PDF 文本安全检查未通过:', err)
          return err
        }
      }
    }
```

- [ ] **Step 4: 修改 Word 解析后增加文本安全检查**

找到（约第 53-56 行）：
```javascript
    } else if (fileType === 'word') {
      console.log('解析 Word 文件...')
      contractText = await parseWord(buffer)
      console.log('Word 解析完成，文字长度:', contractText.length)
    }
```

修改为：
```javascript
    } else if (fileType === 'word') {
      console.log('解析 Word 文件...')
      contractText = await parseWord(buffer)
      console.log('Word 解析完成，文字长度:', contractText.length)

      // Word 文本安全检查
      if (contractText && contractText.length > 0) {
        try {
          await checkTextSecurity(contractText, event.userInfo.openId, event.mpAppId)
          console.log('Word 文本安全检查通过')
        } catch (err) {
          console.error('Word 文本安全检查未通过:', err)
          return err
        }
      }
    }
```

- [ ] **Step 5: 修改 AI 结果返回前增加文本安全检查**

找到（约第 84-87 行）：
```javascript
    // === 4. 解析 AI 返回 ===
    const result = parseAIResult(aiResult, scene)
    console.log('AI 分析完成，风险等级:', result.riskLevel)

    return result
```

修改为：
```javascript
    // === 4. 解析 AI 返回 ===
    const result = parseAIResult(aiResult, scene)
    console.log('AI 分析完成，风险等级:', result.riskLevel)

    // === 5. AI 结果安全检查 ===
    console.log('执行 AI 结果安全检查...')
    const resultText = JSON.stringify(result)
    try {
      await checkTextSecurity(resultText, event.userInfo.openId, event.mpAppId)
      console.log('AI 结果安全检查通过')
    } catch (err) {
      console.error('AI 结果安全检查未通过:', err)
      return err
    }

    return result
```

- [ ] **Step 6: 修改 catch 块，不对安全错误进行兜底处理**

找到（约第 89-92 行）：
```javascript
  } catch (err) {
    console.error('AI 审计失败:', err.message || err)
    return getMockResult(scene)
  }
```

修改为：
```javascript
  } catch (err) {
    console.error('AI 审计失败:', err.message || err)
    // 安全错误直接返回，不走兜底
    if (err.error && err.errorType) {
      return err
    }
    return getMockResult(scene)
  }
```

- [ ] **Step 7: Commit**

```bash
git add cloudfunctions/contractAudit/index.js
git commit -m "feat: 集成微信安全检查接口 (msgSecCheck + mediaCheckAsync)"
```

---

## Task 3: 修改前端 upload.js，增加安全错误弹窗处理

**Files:**
- Modify: `miniprogram/pages/upload/upload.js`

- [ ] **Step 1: 修改 onSubmit 的 catch 分支**

找到（约第 118-122 行）：
```javascript
      .catch(err => {
        console.error('审核失败', err)
        wx.showToast({ title: '审核失败，请重试', icon: 'none' })
        this.setData({ loading: false })
      })
```

修改为：
```javascript
      .catch(err => {
        console.error('审核失败', err)
        // 检查是否是安全错误
        if (err.error && err.errorType) {
          wx.hideLoading()
          wx.showModal({
            title: '内容包含敏感信息',
            content: err.errorMessage + '\n\n建议：' + err.suggestion,
            showCancel: false,
            confirmText: '我知道了'
          })
        } else {
          wx.showToast({ title: '审核失败，请重试', icon: 'none' })
        }
        this.setData({ loading: false })
      })
```

- [ ] **Step 2: Commit**

```bash
git add miniprogram/pages/upload/upload.js
git commit -m "feat: 前端增加安全错误弹窗提示"
```

---

## 自检清单

- [ ] security.js 创建完成，函数签名正确
- [ ] index.js 引入 security.js
- [ ] 图片文件在解析前调用 checkImageSecurity
- [ ] PDF 解析后调用 checkTextSecurity
- [ ] Word 解析后调用 checkTextSecurity
- [ ] AI 结果返回前调用 checkTextSecurity
- [ ] 安全错误不走兜底逻辑，直接返回
- [ ] upload.js 正确处理安全错误并弹窗
- [ ] 所有错误返回格式一致: `{ error: true, errorType, errorMessage, suggestion }`

---

## 后续迭代

- [ ] 图片 OCR 能力（调用微信 OCR API）
- [ ] 微信 OCR 开通及费用确认
