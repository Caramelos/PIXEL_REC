# Recorda 项目下的 Chrome 插件 MVP 架构说明

## 1. 目标
先在 Recorda 主项目下用 Chrome 插件验证轻量录屏工作流，优先覆盖：
- 当前标签页录制
- 桌面/窗口录制
- 可缩放控制窗口
- 页面内悬浮控制层
- 本地 WebM 录制导出

## 2. 明确边界
Chrome 插件 MVP 能稳定做的：
- 通过 `chrome.tabCapture` 录制当前标签页
- 通过 `chrome.desktopCapture` 选择屏幕或窗口录制
- 通过 `chrome.offscreen` 在后台维持录制链路
- 通过独立 popup window 实现可缩放控制窗
- 在当前网页注入可拖拽控制浮层

Chrome 插件 MVP 不适合直接承诺的：
- 任意系统级区域裁切录制
- 跨所有桌面应用的统一悬浮层
- 真正低延迟高质量实时变声
- 重型实时动漫化推理
- 系统级全局快捷键

## 3. 插件分层

```text
popup.html/js
  -> 发起录制、查看状态

background.js (MV3 service worker)
  -> 会话编排、权限、控制窗管理、offscreen 协调

offscreen.html/js
  -> MediaStream 获取、MediaRecorder、blob 下载

panel.html/js
  -> 独立控制窗口，可缩放

content.js
  -> 页面内悬浮控制层，仅对网页场景生效
```

## 4. 录制模式

### 4.1 Tab 模式
- 用户点击扩展按钮
- popup 请求当前活动标签页
- background 调用 `chrome.tabCapture.getMediaStreamId()`
- background 确保 offscreen document 已创建
- background 发送 `START_RECORDING`
- offscreen 使用 `getUserMedia()` 消费 stream id
- `MediaRecorder` 开始写 WebM 数据

### 4.2 Desktop/Window 模式
- background 调用 `chrome.desktopCapture.chooseDesktopMedia()`
- 用户在 Chrome 原生选择器中选择屏幕/窗口
- offscreen 使用返回的 stream id 消费桌面流
- 录制流程与 Tab 模式保持一致

## 5. 可缩放录制窗口定义
本项目将“缩放录制窗口”在 MVP 中定义为：
- 一个由插件创建的独立 `panel.html` 控制窗口
- 用户可通过系统窗口边缘自由调整大小
- 面板用于展示录制状态、来源、计时和停止按钮

对于当前网页，还会额外提供：
- 页面内可拖拽浮层
- 使用 CSS `resize` 提供基础缩放

## 6. 事件协议
- `POPUP_START_RECORDING`
- `POPUP_STOP_RECORDING`
- `OPEN_CONTROL_PANEL`
- `START_RECORDING`
- `STOP_RECORDING`
- `RECORDING_STATE`
- `DOWNLOAD_READY`
- `TOGGLE_OVERLAY`

## 7. 后续从 MVP 升级到正式版的顺序
1. 稳定 WebM 录制与下载
2. 增加麦克风混音
3. 增加页面标注层
4. 增加提词器
5. 增加云端上传与分享
6. 把高阶能力迁回桌面端实现

## 8. 官方能力依据
- `chrome.tabCapture`: 当前标签页媒体流采集
- `chrome.desktopCapture`: 桌面/窗口媒体选择
- `chrome.offscreen`: MV3 后台媒体处理所需隐藏文档

参考：
- [chrome.tabCapture](https://developer.chrome.com/docs/extensions/reference/api/tabCapture)
- [chrome.desktopCapture](https://developer.chrome.com/docs/extensions/reference/api/desktopCapture)
- [chrome.offscreen](https://developer.chrome.com/docs/extensions/reference/offscreen)
