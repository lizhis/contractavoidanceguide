# 合同避坑指南 (Contract Avoidance Guide) - 项目指南

## 项目概述
**合同避坑指南** 是一款基于微信小程序和 AI 技术的合同审计工具。它旨在帮助普通用户识别租房、入职、二手交易等场景中的合同陷阱，提供通俗易懂的风险解读和实用的谈判话术。

### 核心技术栈
- **前端**: 微信原生小程序 (WXML, WXSS, JS)
- **后端**: 微信云开发 (CloudBase) - 云函数、云存储
- **AI 引擎**: MiniMax (模型: `M2-her`)
- **关键库**: `axios` (API 请求), `adm-zip` (Word 解析), `security.js` (微信安全检查)

### 核心目录结构
- `/miniprogram`: 小程序前端代码。
  - `/pages`: 首页 (index)、上传页 (upload)、报告页 (report)。
  - `/services`: `ai-client.js` 抽象了 AI 调用逻辑。
  - `/components`: 自定义 UI 组件（风险徽章、分析卡片、复制按钮）。
- `/cloudfunctions`: 后端逻辑。
  - `contractAudit`: AI 审计核心云函数，包含 PDF/Word 解析及 MiniMax 集成。
  - `ocrRecognize`: 调用微信官方 OCR 接口识别图片文字。
- `/docs`: 项目设计文档、开发计划及 Prompt 优化记录。

---

## 开发与部署指南

### 运行环境要求
1. **微信开发者工具**: 最新稳定版。
2. **AppID**: 需在 `project.config.json` 中配置有效的微信小程序 AppID。
3. **云开发环境**: 需开启云开发并创建环境，环境 ID 需在 `miniprogram/app.js` 或云函数初始化中指定。

### 关键命令与操作
- **安装依赖**:
  ```bash
  # 进入云函数目录安装依赖
  cd cloudfunctions/contractAudit
  npm install
  ```
- **云函数部署**: 在微信开发者工具中右键点击 `cloudfunctions` 目录下的文件夹，选择“上传并部署”。
- **预览/真机调试**: 使用微信开发者工具的“预览”或“真机调试”功能。

### 环境变量与配置
- **MiniMax API KEY**: 当前硬编码在 `cloudfunctions/contractAudit/index.js` 的 `CONFIG` 对象中。
- **安全检查**: 云函数集成了微信内容安全接口 `msgSecCheck` 和 `mediaCheckAsync`。

---

## 开发约定

### 编码规范
- **原生优先**: 坚持使用原生 WXML/WXSS，保持轻量级，避免引入沉重的第三方 UI 框架。
- **逻辑分离**: 业务逻辑应封装在 `miniprogram/services` 中，UI 组件保持纯粹的展示功能。
- **错误处理**: 云函数调用必须包含 `try-catch` 块，并提供兜底模拟数据（见 `contractAudit/index.js` 中的 `getMockResult`）。

### AI 集成约定
- **提示词管理**: AI 的 System Prompt 和 User Prompt 集中在 `cloudfunctions/contractAudit/index.js` 的 `buildPrompt` 函数中管理。
- **返回格式**: 强制要求 AI 返回 JSON 字符串，包含 `riskLevel` (high/medium/low)、`riskScore`、`originalText`、`plainText`、`suggestions` 和 `counterSpeech` 字段。

### 安全要求
- **内容合规**: 所有上传的合同文本和 AI 生成的结果必须通过微信安全检查。
- **凭证保护**: 生产环境建议将 API Key 放入云开发的环境变量中，而非硬编码在代码中。

---

## 常用开发任务
- **添加新场景**:
  1. 在 `miniprogram/utils/constant.js` 中增加场景常量。
  2. 在 `cloudfunctions/contractAudit/index.js` 的 `SCENE_DESC` 和 `getMockResult` 中增加对应描述和兜底数据。
- **调整 AI 风格**: 修改 `cloudfunctions/contractAudit/index.js` 中的 `buildPrompt` 以改变 AI 的语气或分析深度。
