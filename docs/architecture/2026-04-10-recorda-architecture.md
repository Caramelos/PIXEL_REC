# Recorda 技术架构方案

## 1. 目标
在保证桌面录屏稳定性的前提下，把实时动漫化与实时变声作为可插拔增强能力接入，避免核心录制链路被 AI 能力拖垮。

## 2. 推荐架构结论
推荐采用 `Electron + React + TypeScript + Node Native Addon/FFmpeg` 的分层桌面架构，而不是一开始使用更轻但生态约束更强的 Tauri。

推荐原因：
- 录屏、系统权限、全局快捷键、悬浮窗、设备访问在 Electron 生态里更成熟
- 便于接入 FFmpeg、原生音视频处理模块、系统音频采集方案
- 后续接入本地模型推理、音频 DSP、GPU 加速时扩展空间更大

## 3. 总体分层

```text
Renderer (React UI)
  -> IPC Contracts
Main Process (Session Orchestrator)
  -> Capture Engine
  -> Render Engine
  -> Audio Engine
  -> Avatar Engine
  -> Export Engine
  -> Local Persistence
  -> Cloud Sync Adapter
```

## 4. 模块设计

### 4.1 Renderer
负责设置界面、设备选择、录制状态、历史视频、形象设置、导出与分享页面。

约束：
- 只保存 UI 状态与草稿
- 不直接操作系统资源
- 所有录制与导出行为必须通过 IPC 发起

### 4.2 Main Process
这是控制中枢，负责：
- 会话生命周期
- 快捷键
- 悬浮窗
- 权限检查
- 故障恢复
- 任务编排

### 4.3 Capture Engine
负责统一采集以下输入：
- 屏幕
- 窗口
- 区域
- 摄像头
- 麦克风
- 系统音频

设计原则：
- 原始素材先本地落盘缓存
- 合成失败不影响原素材保留
- 录制中的暂停应通过时间轴切片实现，而不是依赖单流硬暂停

### 4.4 Render Engine
负责把以下图层实时合成：
- 录屏主画面
- 鼠标高亮/聚光灯/自动放大
- 标注画布
- 摄像头或动漫形象
- 背景层

建议采用独立图层模型：
- `baseLayer`
- `cursorFxLayer`
- `annotationLayer`
- `avatarLayer`
- `overlayLayer`

这样可以把“录制”和“编辑时重渲染”复用同一套组合规则。

### 4.5 Avatar Engine
这是本产品差异化核心。不要把它设计成必须在线的大模型生成，而是拆成两级模式：

模式 A：实时轻量驱动
- 关键点捕捉
- 2D/2.5D 预设角色骨骼驱动
- 延迟低，适合 P0

模式 B：增强风格化
- 对真人摄像头做风格迁移或卡通化推理
- 成本高，适合逐步引入

P0 建议：
- 先实现 `preset-avatar + stylized-lite`
- 暂缓“全脸高质量二次元重绘”的强依赖

### 4.6 Audio Engine
音频链路建议固定为：

```text
Mic Input
  -> Noise Reduction
  -> Gain / EQ / De-ess
  -> Voice Style Processor
  -> Monitor / Record Bus
  -> Export Mixer
```

关键原则：
- 实时链路和导出链路拆开
- 录制时优先稳定，导出时可做更高质量后处理
- 双音轨导出时同时保留原声轨与处理轨

### 4.7 Export Engine
职责：
- 时间轴裁剪
- 字幕烧录
- 音轨选择
- GIF 输出
- MP4 / 音频文件导出

建议统一由 FFmpeg 驱动，前端只描述 `Edit Decision List`。

## 5. 数据存储设计

### 5.1 本地
- SQLite：会话、素材索引、导出任务、分享记录
- 文件系统：原始视频分片、音频分片、封面、字幕、缓存模型

目录建议：
```text
~/Recorda/
  sessions/
  exports/
  assets/
  cache/
  logs/
```

### 5.2 云端
- 对象存储：视频、GIF、封面、字幕
- 元数据库：分享链接、权限、统计
- 异步任务：转码、字幕识别、缩略图生成

## 6. 性能策略

### 6.1 录制优先级
所有增强能力都不能阻塞录制主链路。优先级排序：
1. 录制不丢帧
2. 音视频不同步不超过阈值
3. 形象与变声可自动降级
4. UI 更新最后考虑

### 6.2 降级策略
- AI 形象过载时切换到轻量风格或静态预设头像
- 鼠标智能放大关闭，只保留点击高亮
- 导出时重做高级渲染，录制时只保留轻量效果

## 7. 跨平台策略

### 7.1 P0 建议平台顺序
1. macOS 首发
2. Windows 跟进

原因：
- 你当前工作环境是 macOS
- 首发更适合聚焦一条系统权限和录制链路

### 7.2 平台抽象
建立统一接口：
- `ScreenCaptureProvider`
- `SystemAudioProvider`
- `GlobalHotkeyProvider`
- `PermissionProvider`

平台差异由 provider 层吸收，不污染业务逻辑。

## 8. 安全与可靠性
- 每次录制创建独立 session 工作目录
- 原始流分段写入，避免单文件损坏导致全盘失败
- 崩溃恢复时自动扫描未完成 session
- 敏感日志默认脱敏
- 上传前由用户显式确认

## 9. 里程碑建议

### M1：稳定录制底座
- 单屏/窗口录制
- 麦克风与摄像头
- 暂停/继续/停止
- 基础导出

### M2：Loom 对齐体验
- 鼠标高亮
- 标注层
- 悬浮条
- 提词器

### M3：Recorda 差异化
- 预设虚拟形象驱动
- 轻度拟人风格
- 实时变声

### M4：分享闭环
- 上传
- 链接分享
- 字幕
- 访问统计

## 10. 技术风险与建议

### 高风险
- 真正高质量“完全动漫化”在低延迟场景下代价极高
- 系统音频采集跨平台差异大
- 变声低延迟与自然度很容易冲突

### 建议
- P0 以“稳定可用”优先，不承诺最重型的实时风格迁移
- 先做“轻度拟人 + 预设角色驱动 + 导出后增强”
- 通过能力标识区分 `realtime-lite` 和 `studio-enhanced`
