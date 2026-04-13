# Recorda

Recorda 是一款面向知识分享、远程协作、教程制作的轻量化录屏工具，核心特色是实时动漫化/轻度拟人化形象生成与声音风格化处理。

## 当前状态
当前仓库已完成：
- 产品 FRD 向工程文档的转换
- 技术架构方案
- P0 实施计划
- 初始 monorepo 工程骨架
- Chrome 插件 MVP 骨架

## 推荐技术栈
- Electron
- React
- TypeScript
- Vite
- Zustand
- Tailwind CSS
- SQLite
- FFmpeg

## 目录结构
```text
apps/
  desktop/
  recorda-extension/
packages/
  contracts/
  shared/
docs/
  frd/
  architecture/
  plans/
```

## Chrome 插件 MVP
Chrome 插件骨架位于 [apps/recorda-extension/manifest.json](/Users/shuang/Desktop/recorda/apps/recorda-extension/manifest.json)。

当前包含：
- `popup.html/js`：录制入口
- `background.js`：MV3 service worker
- `offscreen.html/js`：后台录制
- `panel.html/js`：可缩放控制窗口
- `content.js/css`：页内浮层与基础标注层

加载方式：
1. 打开 `chrome://extensions`
2. 打开开发者模式
3. 选择“加载已解压的扩展程序”
4. 选择 `/Users/shuang/Desktop/recorda/apps/recorda-extension`

## 后续优先事项
1. 验证插件录制链路与浏览器权限行为
2. 打磨标注体验并增加颜色/粗细
3. 增加提词器
4. 增加导出格式转换与分享
5. 再决定哪些高阶能力继续留在插件，哪些回到桌面端
