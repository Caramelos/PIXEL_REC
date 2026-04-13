# Recorda API 级功能需求文档

## 1. 文档目标
本文件将产品级 FRD 转换为工程可执行的 API、模块边界、事件流与数据模型定义，作为前端、桌面端、媒体引擎、AI 引擎与云端服务的统一契约。

## 2. 默认技术假设
- 桌面端：Electron
- UI：React + TypeScript
- 状态管理：Zustand
- 本地数据库：SQLite
- 媒体管线：WebRTC + FFmpeg + 原生桥接
- 实时面部驱动：MediaPipe / OpenSeeFace 类关键点引擎
- 变声与降噪：本地 DSP + 可插拔 AI 音频处理链
- 云端：对象存储 + 分享服务 + 转码任务服务

## 3. 系统边界
系统由以下 6 个子系统组成：
1. `desktop-shell`：窗口、权限、系统托盘、快捷键、悬浮条
2. `capture-engine`：屏幕、窗口、区域、摄像头、麦克风、系统音频采集
3. `render-engine`：鼠标特效、标注层、提词器排除、形象层、背景层合成
4. `avatar-engine`：实时关键点捕捉、风格推理、表情驱动、唇形同步
5. `audio-engine`：降噪、增益、变声、双音轨导出
6. `export-share-service`：导出、本地索引、上传、分享链接、统计

## 4. 核心领域模型

### 4.1 RecordingSession
```ts
type RecordingSession = {
  id: string;
  status: "idle" | "countdown" | "recording" | "paused" | "stopping" | "completed" | "cancelled" | "failed";
  source: CaptureSource;
  media: MediaSettings;
  annotation: AnnotationSettings;
  mouse: MouseEffectSettings;
  prompt: PromptSettings;
  avatar: AvatarSettings;
  voice: VoiceSettings;
  background: BackgroundSettings;
  output: OutputSettings;
  startedAt?: string;
  endedAt?: string;
  localProjectPath: string;
}
```

### 4.2 CaptureSource
```ts
type CaptureSource =
  | { kind: "screen"; displayId: string }
  | { kind: "window"; windowId: string }
  | { kind: "region"; displayId: string; x: number; y: number; width: number; height: number }
  | { kind: "camera"; deviceId: string }
  | { kind: "audio-only"; microphoneId: string; systemAudio: boolean };
```

### 4.3 MediaSettings
```ts
type MediaSettings = {
  resolution: "720p" | "1080p" | "2k" | "4k";
  fps: 24 | 30 | 60;
  bitrateMode: "low" | "medium" | "high" | "custom";
  bitrateKbps?: number;
  format: "mp4" | "webm";
  includeSystemAudio: boolean;
  includeMicrophone: boolean;
  microphoneGain: number;
  microphoneNoiseReduction: boolean;
  includeCamera: boolean;
  cameraMirror: boolean;
}
```

### 4.4 AvatarSettings
```ts
type AvatarSettings = {
  enabled: boolean;
  mode: "anime" | "stylized" | "preset-avatar";
  style: "jp-anime" | "guoman" | "q-cartoon" | "pixar-lite" | "line-art" | "cyber";
  presetAvatarId?: string;
  customImageAssetId?: string;
  emotionMode: "auto" | "manual";
  emotion?: "happy" | "surprised" | "serious" | "eyes-closed";
  position: "left" | "right" | "bottom" | "fullscreen";
  scale: number;
  opacity: number;
  showRealCamera: boolean;
}
```

### 4.5 VoiceSettings
```ts
type VoiceSettings = {
  enabled: boolean;
  preset: "original" | "loli" | "boy" | "mature-female" | "warm-male" | "robot" | "radio" | "cute-cartoon";
  strength: number;
  exportDualTrack: boolean;
  autoLeveling: boolean;
  deEss: boolean;
  mute: boolean;
}
```

### 4.6 VideoAsset
```ts
type VideoAsset = {
  id: string;
  sessionId: string;
  title: string;
  durationMs: number;
  filePath: string;
  coverPath?: string;
  transcriptStatus: "none" | "processing" | "ready" | "failed";
  uploadStatus: "local" | "queued" | "uploading" | "uploaded" | "failed";
  shareId?: string;
  createdAt: string;
}
```

## 5. 本地 IPC / 服务 API 契约

### 5.1 设备发现
```ts
interface DeviceAPI {
  listDisplays(): Promise<DisplayInfo[]>;
  listWindows(): Promise<WindowInfo[]>;
  listCameras(): Promise<MediaDeviceInfo[]>;
  listMicrophones(): Promise<MediaDeviceInfo[]>;
  getPermissions(): Promise<PermissionSnapshot>;
  requestPermission(kind: "screen" | "microphone" | "camera" | "accessibility"): Promise<boolean>;
}
```

### 5.2 录制会话
```ts
interface RecordingAPI {
  createSession(input: CreateSessionInput): Promise<RecordingSession>;
  startSession(sessionId: string): Promise<void>;
  pauseSession(sessionId: string): Promise<void>;
  resumeSession(sessionId: string): Promise<void>;
  cancelSession(sessionId: string): Promise<void>;
  stopSession(sessionId: string): Promise<VideoAsset>;
  getSession(sessionId: string): Promise<RecordingSession>;
  listSessions(): Promise<RecordingSession[]>;
}
```

### 5.3 悬浮控制与快捷键
```ts
interface ControlBarAPI {
  show(): Promise<void>;
  hide(): Promise<void>;
  toggle(): Promise<void>;
  setHotkeys(input: Partial<HotkeySettings>): Promise<HotkeySettings>;
}
```

### 5.4 实时标注
```ts
interface AnnotationAPI {
  enable(sessionId: string): Promise<void>;
  disable(sessionId: string): Promise<void>;
  pushAction(sessionId: string, action: AnnotationAction): Promise<void>;
  undo(sessionId: string): Promise<void>;
  clear(sessionId: string): Promise<void>;
  setFadeMode(sessionId: string, enabled: boolean): Promise<void>;
}
```

### 5.5 动漫化与驱动
```ts
interface AvatarAPI {
  setAvatarConfig(sessionId: string, settings: AvatarSettings): Promise<void>;
  listAvatarPresets(): Promise<AvatarPreset[]>;
  importAvatarImage(filePath: string): Promise<ImportedAvatarAsset>;
  setEmotion(sessionId: string, emotion: AvatarEmotion): Promise<void>;
  getRealtimeStats(sessionId: string): Promise<AvatarRuntimeStats>;
}
```

### 5.6 音频处理
```ts
interface AudioAPI {
  setVoiceConfig(sessionId: string, settings: VoiceSettings): Promise<void>;
  setMicGain(sessionId: string, gain: number): Promise<void>;
  toggleNoiseReduction(sessionId: string, enabled: boolean): Promise<void>;
  getAudioLevels(sessionId: string): Promise<AudioLevelSnapshot>;
}
```

### 5.7 导出
```ts
interface ExportAPI {
  exportVideo(input: ExportVideoInput): Promise<ExportJob>;
  exportGif(input: ExportGifInput): Promise<ExportJob>;
  exportAudio(input: ExportAudioInput): Promise<ExportJob>;
  exportSubtitle(input: ExportSubtitleInput): Promise<ExportJob>;
  listJobs(): Promise<ExportJob[]>;
}
```

### 5.8 上传与分享
```ts
interface ShareAPI {
  uploadAsset(videoId: string): Promise<UploadJob>;
  createShareLink(input: CreateShareLinkInput): Promise<ShareLink>;
  revokeShareLink(shareId: string): Promise<void>;
  getShareStats(shareId: string): Promise<ShareStats>;
}
```

## 6. Renderer 内部前端接口

### 6.1 页面路由
- `/`：主工作台
- `/record/new`：录制前设置
- `/record/live/:sessionId`：录制中界面
- `/library`：历史视频
- `/library/:videoId`：视频详情与分享
- `/avatar`：形象设置
- `/settings`：全局设置

### 6.2 Zustand Store
```ts
type AppStore = {
  devices: DeviceState;
  recordingDraft: RecordingDraftState;
  activeSession?: RecordingSession;
  library: VideoAsset[];
  exports: ExportJob[];
  shares: ShareLink[];
  ui: UIState;
}
```

## 7. 云端 REST API

### 7.1 上传
- `POST /api/uploads/init`
- `PUT /api/uploads/:uploadId/part`
- `POST /api/uploads/:uploadId/complete`

### 7.2 分享
- `POST /api/shares`
- `GET /api/shares/:shareId`
- `DELETE /api/shares/:shareId`
- `GET /api/shares/:shareId/stats`

### 7.3 字幕与转码
- `POST /api/transcripts/jobs`
- `GET /api/transcripts/jobs/:jobId`
- `POST /api/renders/jobs`
- `GET /api/renders/jobs/:jobId`

## 8. 核心事件流

### 8.1 录制启动
1. 用户选择录制源与参数
2. 前端调用 `createSession`
3. 主进程校验权限与设备可用性
4. 开启 3 秒倒计时
5. `capture-engine` 启动采集
6. `render-engine` 挂载鼠标层、标注层、形象层
7. `audio-engine` 挂载麦克风、系统音频、变声链
8. 状态切换为 `recording`

### 8.2 实时动漫化链路
1. 摄像头帧输入
2. 面部关键点检测
3. 表情参数归一化
4. 风格模型推理或骨骼驱动
5. 唇形同步与情绪融合
6. 输出透明背景角色帧
7. 合成到最终录制帧

### 8.3 导出链路
1. 用户选择导出范围和格式
2. 时间轴裁剪与片头合成
3. 视频轨、音轨、字幕轨合成
4. FFmpeg 统一封装
5. 产出本地文件并更新索引

## 9. 性能指标映射
- 捕获渲染总延迟：`< 120ms`
- 动漫化推理延迟：`< 200ms`
- 变声延迟：`< 150ms`
- 形象帧率：`>= 24fps`
- 标注绘制帧率：`>= 30fps`
- 录制期间 CPU：普通笔记本场景目标 `< 40%`

## 10. 异常处理要求
- 权限缺失：展示权限向导与平台级说明
- 设备断开：自动降级并提示切换
- 动漫化引擎过载：自动回退到轻量模式或关闭形象渲染
- 变声引擎异常：自动切换原声并保留录制不中断
- 导出失败：保留原始素材和恢复点
- 上传失败：支持断点续传和重试

## 11. 平台差异要求

### 11.1 macOS
- 优先支持系统屏幕录制权限
- 支持窗口采集和区域采集
- 系统音频采集需要驱动或虚拟音频方案适配

### 11.2 Windows
- 基于 Desktop Duplication / Windows Graphics Capture
- 支持 WASAPI 系统音频回环

## 12. P0 范围内的 API 最小集
- 设备发现 API
- 录制会话 API
- 标注 API
- 动漫化配置 API
- 音频配置 API
- 导出视频 API

P0 不强制落地：
- 云端分享统计
- 嵌入网页
- 多端同步
