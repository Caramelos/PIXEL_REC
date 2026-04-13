const OFFSCREEN_DOCUMENT_PATH = "offscreen.html";
const PANEL_PATH = "panel.html";
const STORAGE_KEY = "recordingState";
let countdownToken = 0;

const recordingState = {
  status: "idle",
  mode: null,
  startedAt: null,
  pausedAt: null,
  accumulatedMs: 0,
  panelWindowId: null,
  activeTabId: null,
  includeAudio: true,
  includeMic: true,
  overlayVisible: true,
  annotationEnabled: false,
  annotationTool: "pen",
  lastError: null,
  lastDownload: null,
  countdownSeconds: 3,
  logs: [],
  face: {
    style: "pixar-lite",
    intensity: 62,
    position: "right",
    blend: 0.7
  },
  voice: {
    mode: "original",
    preset: "warm-male",
    strength: 48,
    denoise: true,
    deEss: true,
    autoLevel: true
  },
  prompt: {
    visible: false,
    text: "Welcome to Recorda.\nUse this local prompter for smoother narration.",
    position: "right",
    fontSize: 18,
    opacity: 0.92,
    autoScroll: false
  },
  camera: {
    enabled: false,
    size: 0.32,
    position: "right-bottom",
    animeBackground: "soft-cream",
    accessory: "none",
    shape: "circle",
    mirrored: true
  },
  auth: {
    status: "signed-out",
    provider: null,
    email: ""
  }
};

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.set({ [STORAGE_KEY]: recordingState });
});

const stateReady = hydrateState();

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  void handleMessage(message, sender)
    .then((result) => sendResponse({ ok: true, ...result }))
    .catch((error) => {
      sendResponse({
        ok: false,
        error: error instanceof Error ? error.message : "Unknown error"
      });
    });

  return true;
});

async function handleMessage(message, sender) {
  await stateReady;

  switch (message?.type) {
    case "POPUP_START_RECORDING":
      return startRecordingFlow(message.payload);
    case "POPUP_STOP_RECORDING":
      await stopRecordingFlow();
      return {};
    case "POPUP_PAUSE_RECORDING":
      await pauseRecordingFlow();
      return {};
    case "POPUP_RESUME_RECORDING":
      await resumeRecordingFlow();
      return {};
    case "OPEN_CONTROL_PANEL":
      await ensurePanelWindow();
      return {};
    case "GET_RECORDING_STATE":
      return { state: recordingState };
    case "GET_RECORDING_LOGS":
      return { logs: recordingState.logs };
    case "AUTH_SIGN_IN":
      updateRecordingState({
        auth: {
          status: "signed-in",
          provider: message.provider ?? "email",
          email: message.email ?? "demo@recorda.app"
        }
      });
      pushLog(`已登录工作台：${message.provider ?? "email"}`);
      await broadcastState();
      return { state: recordingState };
    case "AUTH_SIGN_OUT":
      updateRecordingState({
        auth: {
          status: "signed-out",
          provider: null,
          email: ""
        }
      });
      pushLog("已退出登录。");
      await broadcastState();
      return { state: recordingState };
    case "OFFSCREEN_RECORDING_STARTED":
      updateRecordingState({
        status: "recording",
        startedAt: Date.now(),
        pausedAt: null,
        accumulatedMs: 0,
        lastError: null
      });
      pushLog("录制已开始。");
      await broadcastState();
      return {};
    case "OFFSCREEN_RECORDING_STOPPED":
      updateRecordingState({
        status: "idle",
        mode: null,
        startedAt: null,
        pausedAt: null,
        accumulatedMs: 0
      });
      pushLog("录制已停止。");
      await broadcastState();
      return {};
    case "OFFSCREEN_RECORDING_PAUSED":
      updateRecordingState({
        status: "paused",
        pausedAt: Date.now()
      });
      pushLog("录制已暂停。");
      await broadcastState();
      return {};
    case "OFFSCREEN_RECORDING_RESUMED": {
      const resumedAt = Date.now();
      const pausedDelta = recordingState.pausedAt ? resumedAt - recordingState.pausedAt : 0;
      updateRecordingState({
        status: "recording",
        startedAt: recordingState.startedAt ? recordingState.startedAt + pausedDelta : resumedAt,
        pausedAt: null
      });
      pushLog("录制已继续。");
      await broadcastState();
      return {};
    }
    case "OFFSCREEN_RECORDING_FAILED":
      updateRecordingState({
        status: "error",
        mode: null,
        startedAt: null,
        pausedAt: null,
        accumulatedMs: 0,
        countdownSeconds: 3,
        lastError: message.error ?? "Recording failed."
      });
      pushLog(`录制失败：${message.error ?? "未知错误"}`);
      await notifyTabOverlay(false);
      await notifyAnnotationState(false);
      await notifyPromptState(false);
      await notifyCameraState(false);
      await broadcastState();
      return {};
    case "OFFSCREEN_RECORDING_CHUNK_READY":
      return persistRecording(message.payload);
    case "DOWNLOAD_COMPLETE":
      updateRecordingState({
        lastDownload: message.payload ?? null
      });
      pushLog(`文件已保存：${message.payload?.filename ?? "recorda.webm"}`);
      await broadcastState();
      return {};
    case "PANEL_READY":
      await broadcastState();
      return {};
    case "TOGGLE_IN_PAGE_OVERLAY":
      updateRecordingState({ overlayVisible: message.visible });
      await notifyTabOverlay(message.visible);
      await broadcastState();
      return {};
    case "TOGGLE_ANNOTATION":
      updateRecordingState({ annotationEnabled: message.enabled });
      await ensureActiveTab();
      await notifyAnnotationState();
      await broadcastState();
      return {};
    case "SET_ANNOTATION_TOOL":
      updateRecordingState({ annotationTool: message.tool ?? "pen" });
      await notifyAnnotationTool();
      await broadcastState();
      return {};
    case "UNDO_ANNOTATION":
      await notifyUndoAnnotation();
      return {};
    case "CLEAR_ANNOTATION":
      await notifyClearAnnotation();
      return {};
    case "LOG_EVENT":
      pushLog(message.message ?? "收到调试事件。");
      await broadcastState();
      return {};
    case "UPDATE_FACE_SETTINGS":
      updateRecordingState({
        face: {
          ...recordingState.face,
          ...message.payload
        }
      });
      pushLog("面部处理设置已更新。");
      await broadcastState();
      return {};
    case "UPDATE_VOICE_SETTINGS":
      updateRecordingState({
        voice: {
          ...recordingState.voice,
          ...message.payload
        }
      });
      pushLog("声音处理设置已更新。");
      await broadcastState();
      return {};
    case "UPDATE_PROMPT_SETTINGS":
      updateRecordingState({
        prompt: {
          ...recordingState.prompt,
          ...message.payload
        }
      });
      pushLog("提词器设置已更新。");
      await ensureActiveTab();
      await notifyPromptState();
      await broadcastState();
      return {};
    case "UPDATE_CAMERA_SETTINGS":
      updateRecordingState({
        camera: {
          ...recordingState.camera,
          ...message.payload
        }
      });
      pushLog("人像画面设置已更新。");
      await ensureActiveTab();
      await notifyCameraState();
      await broadcastState();
      return {};
    default:
      return {};
  }
}

async function startRecordingFlow({ mode, includeAudio = true, includeMic = true, countdown = 3 }) {
  if (
    recordingState.status === "recording" ||
    recordingState.status === "preparing" ||
    recordingState.status === "countdown"
  ) {
    throw new Error("Recording is already in progress.");
  }

  const [activeTab] = await chrome.tabs.query({
    active: true,
    currentWindow: true
  });

  if (!activeTab?.id) {
    throw new Error("No active tab found.");
  }

  recordingState.activeTabId = activeTab.id;
  countdownToken += 1;
  const currentToken = countdownToken;

  await ensureOffscreenDocument();
  await ensurePanelWindow();

  let streamConfig;

  if (mode === "tab") {
    const streamId = await chrome.tabCapture.getMediaStreamId({
      targetTabId: activeTab.id
    });

    streamConfig = {
      mode,
      source: "tab",
      streamId,
      includeAudio,
      includeMic,
      targetTabId: activeTab.id
    };
  } else if (mode === "desktop") {
    const streamId = await chooseDesktopMedia(activeTab);

    streamConfig = {
      mode,
      source: "desktop",
      streamId,
      includeAudio,
      includeMic
    };
  } else {
    throw new Error("Unsupported recording mode.");
  }

  updateRecordingState({
    status: "countdown",
    mode,
    includeAudio,
    includeMic,
    lastError: null,
    countdownSeconds: countdown,
    pausedAt: null,
    accumulatedMs: 0
  });
  pushLog(`准备开始${mode === "desktop" ? "桌面/窗口" : "标签页"}录制。`);
  await broadcastState();

  await runCountdown(countdown, currentToken);

  if (currentToken !== countdownToken || recordingState.status === "idle") {
    pushLog("录制启动已取消。");
    await broadcastState();
    return { state: recordingState };
  }

  updateRecordingState({
    status: "preparing"
  });
  pushLog("正在连接录制流。");
  await broadcastState();

  const startResponse = await safeRuntimeMessage({
    type: "START_RECORDING",
    target: "offscreen",
    payload: streamConfig
  });

  if (startResponse && startResponse.ok === false) {
    throw new Error(startResponse.error ?? "Offscreen start failed.");
  }

  await notifyTabOverlay(recordingState.overlayVisible);
  await notifyAnnotationState();
  await notifyAnnotationTool();
  await notifyPromptState();
  await notifyCameraState();
  await broadcastState();
  return { state: recordingState };
}

async function ensureActiveTab() {
  if (recordingState.activeTabId) {
    try {
      await chrome.tabs.get(recordingState.activeTabId);
      return recordingState.activeTabId;
    } catch {
      updateRecordingState({ activeTabId: null });
    }
  }

  const [activeTab] = await chrome.tabs.query({
    active: true,
    currentWindow: true
  });

  if (activeTab?.id) {
    updateRecordingState({ activeTabId: activeTab.id });
    return activeTab.id;
  }

  return null;
}

async function stopRecordingFlow() {
  if (recordingState.status === "idle" || recordingState.status === "error") {
    return;
  }

  if (recordingState.status === "countdown") {
    countdownToken += 1;
    updateRecordingState({
      status: "idle",
      mode: null,
      countdownSeconds: 3
    });
    pushLog("已取消倒计时。");
    await notifyTabOverlay(false);
    await notifyAnnotationState(false);
    await notifyPromptState(false);
    await broadcastState();
    return;
  }

  const stopResponse = await safeRuntimeMessage({
    type: "STOP_RECORDING",
    target: "offscreen"
  });

  if (stopResponse && stopResponse.ok === false) {
    pushLog(`停止录制时收到错误：${stopResponse.error ?? "未知错误"}`);
  }

  await notifyTabOverlay(false);
  await notifyAnnotationState(false);
  await notifyPromptState(false);
  await notifyCameraState(false);
  updateRecordingState({ status: "stopping" });
  pushLog("正在停止录制并保存文件。");
  await broadcastState();
}

async function pauseRecordingFlow() {
  if (recordingState.status !== "recording") {
    return;
  }

  const pauseResponse = await safeRuntimeMessage({
    type: "PAUSE_RECORDING",
    target: "offscreen"
  });

  if (pauseResponse && pauseResponse.ok === false) {
    throw new Error(pauseResponse.error ?? "Pause failed.");
  }
}

async function resumeRecordingFlow() {
  if (recordingState.status !== "paused") {
    return;
  }

  const resumeResponse = await safeRuntimeMessage({
    type: "RESUME_RECORDING",
    target: "offscreen"
  });

  if (resumeResponse && resumeResponse.ok === false) {
    throw new Error(resumeResponse.error ?? "Resume failed.");
  }
}

async function chooseDesktopMedia(activeTab) {
  return new Promise((resolve, reject) => {
    const requestId = chrome.desktopCapture.chooseDesktopMedia(
      ["screen", "window", "audio"],
      activeTab,
      (streamId) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }

        if (!streamId) {
          reject(new Error("Desktop capture was cancelled."));
          return;
        }

        resolve(streamId);
      }
    );

    if (!requestId) {
      reject(new Error("Unable to open desktop media picker."));
    }
  });
}

async function ensureOffscreenDocument() {
  const offscreenUrl = chrome.runtime.getURL(OFFSCREEN_DOCUMENT_PATH);
  const existingContexts =
    typeof chrome.runtime.getContexts === "function"
      ? await chrome.runtime.getContexts({
          contextTypes: ["OFFSCREEN_DOCUMENT"],
          documentUrls: [offscreenUrl]
        })
      : [];

  if (existingContexts.length > 0) {
    return;
  }

  await chrome.offscreen.createDocument({
    url: OFFSCREEN_DOCUMENT_PATH,
    reasons: ["USER_MEDIA"],
    justification: "Record media streams for the Recorda extension."
  });
}

async function ensurePanelWindow() {
  if (recordingState.panelWindowId) {
    try {
      await chrome.windows.get(recordingState.panelWindowId);
      return;
    } catch {
      updateRecordingState({ panelWindowId: null });
    }
  }

  const panelUrl = chrome.runtime.getURL(PANEL_PATH);
  const panelWindow = await chrome.windows.create({
    url: panelUrl,
    type: "popup",
    width: 420,
    height: 320,
    focused: false
  });

  updateRecordingState({ panelWindowId: panelWindow.id ?? null });
}

async function notifyTabOverlay(visible) {
  if (!recordingState.activeTabId) {
    return;
  }

  try {
    await chrome.tabs.sendMessage(recordingState.activeTabId, {
        type: "SET_RECORDING_OVERLAY",
        visible,
        state: recordingState
    });
  } catch {
    return;
  }
}

async function notifyAnnotationState(forceEnabled) {
  if (!recordingState.activeTabId) {
    return;
  }

  try {
    await chrome.tabs.sendMessage(recordingState.activeTabId, {
      type: "SET_ANNOTATION_MODE",
      enabled:
        typeof forceEnabled === "boolean"
          ? forceEnabled
          : recordingState.annotationEnabled && recordingState.status === "recording"
    });
  } catch {
    return;
  }
}

async function notifyAnnotationTool() {
  if (!recordingState.activeTabId) {
    return;
  }

  try {
    await chrome.tabs.sendMessage(recordingState.activeTabId, {
      type: "SET_ANNOTATION_TOOL",
      tool: recordingState.annotationTool
    });
  } catch {
    return;
  }
}

async function notifyClearAnnotation() {
  if (!recordingState.activeTabId) {
    return;
  }

  try {
    await chrome.tabs.sendMessage(recordingState.activeTabId, {
      type: "CLEAR_ANNOTATIONS"
    });
  } catch {
    return;
  }
}

async function notifyUndoAnnotation() {
  if (!recordingState.activeTabId) {
    return;
  }

  try {
    await chrome.tabs.sendMessage(recordingState.activeTabId, {
      type: "UNDO_ANNOTATION"
    });
  } catch {
    return;
  }
}

async function notifyPromptState(forceVisible) {
  if (!recordingState.activeTabId) {
    return;
  }

  try {
    await chrome.tabs.sendMessage(recordingState.activeTabId, {
      type: "SET_PROMPT_STATE",
      payload: {
        ...recordingState.prompt,
        visible: typeof forceVisible === "boolean" ? forceVisible : recordingState.prompt.visible
      }
    });
  } catch {
    return;
  }
}

async function notifyCameraState(forceEnabled) {
  if (!recordingState.activeTabId) {
    return;
  }

  try {
    await chrome.tabs.sendMessage(recordingState.activeTabId, {
      type: "SET_CAMERA_STATE",
      payload: {
        ...recordingState.camera,
        enabled: typeof forceEnabled === "boolean" ? forceEnabled : recordingState.camera.enabled
      }
    });
  } catch {
    return;
  }
}

async function broadcastState() {
  await chrome.storage.local.set({ [STORAGE_KEY]: recordingState });
  await safeRuntimeMessage({
    type: "RECORDING_STATE",
    payload: recordingState
  });
}

function updateRecordingState(patch) {
  Object.assign(recordingState, patch);
}

function pushLog(message) {
  const entry = `${new Date().toLocaleTimeString("zh-CN", { hour12: false })}  ${message}`;
  recordingState.logs = [entry, ...recordingState.logs].slice(0, 12);
}

async function hydrateState() {
  try {
    const stored = await chrome.storage.local.get(STORAGE_KEY);
    if (stored[STORAGE_KEY]) {
      Object.assign(recordingState, {
        ...stored[STORAGE_KEY],
        status: ["recording", "paused", "preparing", "countdown", "stopping"].includes(stored[STORAGE_KEY].status)
          ? "idle"
          : stored[STORAGE_KEY].status,
        startedAt: null,
        pausedAt: null,
        panelWindowId: null
      });
    }
  } catch {
    pushLog("后台状态恢复失败，已使用默认状态。");
  }
}

async function runCountdown(seconds, token) {
  if (!seconds || seconds <= 0) {
    return;
  }

  for (let remaining = seconds; remaining > 0; remaining -= 1) {
    if (token !== countdownToken) {
      return;
    }
    updateRecordingState({ countdownSeconds: remaining });
    pushLog(`倒计时 ${remaining}s`);
    await broadcastState();
    await sleep(1000);
  }
}

async function persistRecording(payload) {
  const { dataUrl, filename } = payload ?? {};

  if (!dataUrl || !filename) {
    throw new Error("Missing recording payload.");
  }

  const downloadId = await chrome.downloads.download({
    url: dataUrl,
    filename,
    saveAs: true
  });

  await safeRuntimeMessage({
    type: "DOWNLOAD_COMPLETE",
    payload: {
      downloadId,
      filename
    }
  });

  return {
    downloadId,
    filename
  };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function safeRuntimeMessage(payload) {
  try {
    return await chrome.runtime.sendMessage(payload);
  } catch {
    return null;
  }
}

chrome.windows.onRemoved.addListener((windowId) => {
  if (windowId === recordingState.panelWindowId) {
    updateRecordingState({ panelWindowId: null });
  }
});
