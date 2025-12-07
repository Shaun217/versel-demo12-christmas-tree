# 🎄 Grand Luxury Interactive Christmas Tree

> 一个融合了 WebGL 高端视觉与 AI 手势交互的沉浸式 3D 体验。
> 无需构建工具，纯原生 JavaScript 实现，展现“特朗普式”的奢华美学。

![License](https://img.shields.io/badge/license-MIT-d4af37.svg) ![Tech](https://img.shields.io/badge/tech-Three.js%20%7C%20TensorFlow.js-004225.svg)

## ✨ 项目亮点 (Highlights)

- **💎 极致奢华视觉**：主色调采用深祖母绿（Deep Emerald）与高光香槟金（Champagne Gold），配合电影级 **Bloom（辉光）** 后期处理，营造梦幻氛围。
- **🤖 AI 手势交互**：集成 **TensorFlow.js (Handpose)** 模型，通过摄像头实时捕捉手势，实现无接触式操控。
- **🌌 动态粒子系统**：15,000+ 个自定义 Shader 粒子，在“混沌（Chaos）”与“秩序（Tree）”两种形态间丝滑变形。
- **⚡️ 零构建架构**：摒弃复杂的 npm/webpack 构建流程，利用 ES Modules 和 Import Maps，实现**“写完即部署”**的极简开发体验。

## 🎮 交互指南 (Controls)

本项目通过摄像头捕捉你的手部动作来控制场景：

| 手势 / 动作 | 效果 (Effect) | 状态 |
| :--- | :--- | :--- |
| **🖐 张开手掌 (Open Hand)** | **Unleash Chaos**：树木解体，化作漫天金色星尘与悬浮照片。 | `Progress -> 0` |
| **✊ 握紧拳头 (Closed Fist)** | **Form Tree**：所有粒子优雅汇聚，重塑为一颗完美的圣诞树。 | `Progress -> 1` |
| **👋 移动手掌 (Move Hand)** | **Camera Parallax**：摄像机跟随手部位置微调角度，产生视差效果。 | `Camera Rotate` |

## 🛠 技术栈 (Tech Stack)

- **Core**: Vanilla JavaScript (ES6+ Modules)
- **3D Engine**: [Three.js](https://threejs.org/) (via CDN)
- **AI / CV**: [TensorFlow.js Handpose](https://github.com/tensorflow/tfjs-models/tree/master/handpose)
- **Post-processing**: UnrealBloomPass
- **Styling**: CSS3 (Glassmorphism UI) + Cinzel Font

## 🚀 快速部署 (Deployment)

本项目不需要 Node.js 环境，不需要 `npm install`。

### 方案 A：部署到 Vercel (推荐)
1.  将本项目 (`index.html`, `style.css`, `script.js`, `README.md`) 上传至 GitHub 仓库。
2.  在 Vercel 中导入该仓库。
3.  点击 **Deploy**。
4.  等待 30 秒，即可访问。

### 方案 B：本地运行
由于浏览器的安全策略（CORS 和 模块加载），你不能直接双击打开 `index.html`。你需要一个本地服务器：

* **VS Code 用户**: 安装 "Live Server" 插件，右键 `index.html` -> "Open with Live Server"。
* **Python 用户**: 在终端运行 `python -m http.server 8000`。

## 📂 文件结构

```text
├── index.html   // 入口文件，包含 Import Maps 和 UI 结构
├── style.css    // 黑金风格样式定义
├── script.js    // 核心引擎：Three.js 场景、Shader 代码、AI 逻辑
└── README.md    // 项目说明