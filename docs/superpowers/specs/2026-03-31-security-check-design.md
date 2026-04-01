# 合同避坑指南 - 安全检查功能设计

> **Date:** 2026-03-31
> **Status:** Approved

## 1. 概述

为云函数 `contractAudit` 集成微信安全检查接口，对用户上传的文件和 AI 生成的内容进行安全检测，拦截违规内容并告知用户。

## 2. 安全检查点

| 检查点 | 时机 | 微信 API | 违规处理 |
|--------|------|----------|----------|
| 图片文件 | 文件解析前 | `security.mediaCheckAsync` | 返回错误，弹窗提示 |
| 合同文本 | 解析后、AI 调用前 | `security.msgSecCheck` | 返回错误，弹窗提示 |
| AI 结果 | AI 返回后 | `security.msgSecCheck` | 返回错误，弹窗提示 |

## 3. 流程设计

```
用户上传文件 (PDF/Word/图片)
     ↓
上传到云存储 → 获得 fileID
     ↓
云函数 contractAudit 被调用
     ↓
┌─────────────────────────────────────┐
│ 1. 图片文件 → mediaCheckAsync        │
│    - 违规 → 返回结构化错误           │
│    - 通过 → 跳过 OCR（本次不实现）   │
├─────────────────────────────────────┤
│ 2. PDF 文件 → parsePDF → msgSecCheck │
│    Word 文件 → parseWord → msgSecCheck│
│    - 违规 → 返回结构化错误           │
│    - 通过 → 继续                     │
├─────────────────────────────────────┤
│ 3. 调用 MiniMax AI                  │
├─────────────────────────────────────┤
│ 4. AI 结果 → msgSecCheck            │
│    - 违规 → 返回结构化错误           │
│    - 通过 → 返回正常结果             │
└─────────────────────────────────────┘
```

## 4. 错误返回格式

所有安全检查违规时，返回统一结构：

```json
{
  "error": true,
  "errorType": "image" | "text" | "ai_result",
  "errorMessage": "具体违规原因",
  "suggestion": "建议如何修改"
}
```

- `errorType` 含义：
  - `image`：图片包含违规内容
  - `text`：合同文本包含违规内容
  - `ai_result`：AI 生成内容包含违规内容
- `errorMessage`：微信返回的违规原因
- `suggestion`：给用户的修改建议

## 5. 前端适配

`miniprogram/pages/upload/upload.js` 的 `onSubmit` 方法：

```javascript
.catch(err => {
  // 检查是否是安全错误
  if (err.error) {
    wx.showModal({
      title: '内容包含敏感信息',
      content: err.errorMessage + '\n\n建议：' + err.suggestion,
      showCancel: false
    })
    return
  }
  // 其他错误
  wx.showToast({ title: '审核失败，请重试', icon: 'none' })
})
```

## 6. 新增文件

### `cloudfunctions/contractAudit/security.js`

```javascript
// checkImageSecurity(buffer) - 图片安全检查
// checkTextSecurity(text) - 文本安全检查
// createSecurityError(type, message, suggestion) - 构造错误返回
```

## 7. 修改文件

### `cloudfunctions/contractAudit/index.js`

- 主函数流程增加安全检查节点
- `parsePDF` 调用后增加 `checkTextSecurity`
- `parseWord` 调用后增加 `checkTextSecurity`
- `callMiniMax` 返回后增加 `checkTextSecurity`
- 图片类型增加 `checkImageSecurity`

### `miniprogram/pages/upload/upload.js`

- `onSubmit` 的 catch 分支增加安全错误处理逻辑

## 8. 后续迭代

- [ ] 图片 OCR 能力（调用微信 OCR API）
- [ ] 微信 OCR 开通及费用确认

## 9. 依赖

- 微信小程序基础库 v2.10+（security API）
- 云函数环境支持 HTTPS 调用
