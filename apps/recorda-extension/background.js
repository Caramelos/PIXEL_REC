const OFFSCREEN_DOCUMENT_PATH = "offscreen.html";
const STORAGE_KEY = "recordingState";
const FALLBACK_RECORDING_URL = "https://www.google.com/?recorda=overlay";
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
  includeMic: false,
  overlayVisible: true,
  annotationEnabled: false,
  annotationTool: "pen",
  lastError: null,
  lastDownload: null,
  activeTabUrl: "",
  countdownSeconds: 3,
  logs: [],
  face: {
    style: "none",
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
    position: "left-bottom",
    animeBackground: "none",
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
  void clearActionStatus();
});

chrome.runtime.onStartup.addListener(() => {
  void clearActionStatus();
});

const stateReady = hydrateState();

chrome.action.onClicked.addListener((tab) => {
  void handleActionClick(tab).catch(async (error) => {
    await reportActionFailure(tab, error);
  });
});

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
    case "START_TAB_RECORDING":
      return startTabRecordingFromPage(message.payload, sender.tab);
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
      return {};
    case "GET_RECORDING_STATE":
      return { state: recordingState };
    case "GET_RECORDING_LOGS":
      return { logs: recordingState.logs };
    case "AUTH_SIGN_IN":
      updateRecordingState({
        includeMic: false,
        camera: {
          ...recordingState.camera,
          enabled: false
        },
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
      await notifyTabOverlay(true);
      await notifyRecordingError(recordingState.lastError);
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

async function startRecordingFlow({ mode, includeAudio = true, includeMic = false, countdown = 3, targetTabId = null }) {
  if (
    recordingState.status === "recording" ||
    recordingState.status === "preparing" ||
    recordingState.status === "countdown"
  ) {
    throw new Error("Recording is already in progress.");
  }

  const activeTab = targetTabId
    ? await chrome.tabs.get(targetTabId).catch(() => null)
    : await getActiveTab();

  if (!activeTab?.id) {
    throw new Error("No active tab found.");
  }

  recordingState.activeTabId = activeTab.id;
  countdownToken += 1;
  const currentToken = countdownToken;

  await ensureContentScript(activeTab);
  await ensureOffscreenDocument();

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

async function handleActionClick(tab) {
  await stateReady;

  if (recordingState.status === "recording" || recordingState.status === "paused" || recordingState.status === "countdown") {
    await stopRecordingFlow();
    await updateActionBadge("", "#020617");
    return;
  }

  let activeTab = await resolveActionTab(tab);
  pushLog(`点击插件：tab=${activeTab?.id ?? "none"} url=${activeTab?.url ?? "none"}`);

  if (!activeTab?.id || !isScriptableUrl(activeTab.url)) {
    activeTab = await openFallbackRecordingPage(activeTab);
  }

  updateRecordingState({
    activeTabId: activeTab.id,
    activeTabUrl: activeTab.url ?? "",
    includeMic: false,
    overlayVisible: true,
    camera: {
      ...recordingState.camera,
      enabled: false,
      position: "left-bottom"
    }
  });
  const injected = await ensureContentScript(activeTab);
  if (!injected) {
    updateRecordingState({
      status: "error",
      lastError: `页面注入失败：${activeTab.url ?? "unknown url"}`
    });
    pushLog(recordingState.lastError);
    await broadcastState();
    await updateActionBadge("INJ", "#ac2b00", recordingState.lastError);
    return;
  }

  await notifyRecordingSetup();
  await clearActionStatus();
}

async function openFallbackRecordingPage(activeTab) {
  pushLog("当前页面不允许注入 overlay，正在打开 Google 录制画布。");
  await updateActionBadge("OPEN", "#2563eb", "Recorda is opening a recordable Google page.");

  const fallbackTab = activeTab?.id
    ? await chrome.tabs.update(activeTab.id, { url: FALLBACK_RECORDING_URL, active: true })
    : await chrome.tabs.create({ url: FALLBACK_RECORDING_URL, active: true });

  const completedTab = await waitForTabComplete(fallbackTab.id, 5000);

  if (!completedTab?.id || !isScriptableUrl(completedTab.url)) {
    throw new Error("无法打开可注入的录制页面。请手动打开 https://www.google.com/ 后再点击 Recorda。");
  }

  return completedTab;
}

async function startTabRecordingFromPage(payload = {}, tab) {
  const activeTab = await resolveActionTab(tab);
  if (!activeTab?.id || !isScriptableUrl(activeTab.url)) {
    throw new Error("请在普通网页里开始 Recorda 录制。");
  }

  updateRecordingState({
    activeTabId: activeTab.id,
    activeTabUrl: activeTab.url ?? "",
    overlayVisible: true,
    camera: {
      ...recordingState.camera,
      enabled: Boolean(payload.includeCamera),
      position: "left-bottom"
    }
  });
  await notifyTabOverlay(true);
  await notifyCameraState(Boolean(payload.includeCamera));
  await updateActionBadge("REC", "#ac2b00", "Recorda is recording this tab. Click again to stop.");

  return startRecordingFlow({
    mode: payload.mode === "desktop" ? "desktop" : "tab",
    countdown: 0,
    includeAudio: true,
    includeMic: payload.includeMic === true,
    targetTabId: activeTab.id
  });
}

async function reportActionFailure(tab, error) {
  const message = error instanceof Error ? error.message : "Action click failed.";
  const activeTab = await resolveActionTab(tab);

  updateRecordingState({
    status: "error",
    activeTabUrl: activeTab?.url ?? recordingState.activeTabUrl,
    lastError: message
  });
  pushLog(`点击插件启动失败：${message}`);

  if (activeTab?.id && isScriptableUrl(activeTab.url)) {
    recordingState.activeTabId = activeTab.id;
    await ensureContentScript(activeTab);
    await notifyTabOverlay(true);
    await notifyRecordingError(message);
  }

  await broadcastState();
  await updateActionBadge("ERR", "#ac2b00", `Recorda start failed: ${message}`);
}

async function getActiveTab() {
  const [lastFocusedTab] = await chrome.tabs.query({
    active: true,
    lastFocusedWindow: true
  });

  if (lastFocusedTab) {
    return lastFocusedTab;
  }

  const [currentWindowTab] = await chrome.tabs.query({
    active: true,
    currentWindow: true
  });
  return currentWindowTab ?? null;
}

async function resolveActionTab(actionTab) {
  const queriedTab = await getActiveTab();

  if (queriedTab?.id && isScriptableUrl(queriedTab.url)) {
    return queriedTab;
  }

  if (actionTab?.id && isScriptableUrl(actionTab.url)) {
    return actionTab;
  }

  return queriedTab ?? actionTab ?? null;
}

async function waitForTabComplete(tabId, timeoutMs = 5000) {
  if (!tabId) {
    return null;
  }

  const currentTab = await chrome.tabs.get(tabId).catch(() => null);
  if (currentTab?.status === "complete") {
    return currentTab;
  }

  return new Promise((resolve) => {
    let done = false;
    const finish = async () => {
      if (done) {
        return;
      }
      done = true;
      chrome.tabs.onUpdated.removeListener(listener);
      clearTimeout(timer);
      resolve(await chrome.tabs.get(tabId).catch(() => currentTab));
    };
    const listener = (updatedTabId, changeInfo) => {
      if (updatedTabId === tabId && changeInfo.status === "complete") {
        void finish();
      }
    };
    const timer = setTimeout(() => {
      void finish();
    }, timeoutMs);
    chrome.tabs.onUpdated.addListener(listener);
  });
}

async function ensureContentScript(tab) {
  if (!tab?.id || !isScriptableUrl(tab.url)) {
    return false;
  }

  let hasContentScript = false;
  try {
    await chrome.tabs.sendMessage(tab.id, { type: "PING_CONTENT_SCRIPT" });
    hasContentScript = true;
  } catch {
    hasContentScript = false;
  }

  try {
    await chrome.scripting.insertCSS({
      target: { tabId: tab.id },
      files: ["content.css"]
    });
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["content.js"]
    });
    return true;
  } catch (error) {
    if (hasContentScript) {
      pushLog(`页面 overlay 使用已注入脚本：${error instanceof Error ? error.message : "未知错误"}`);
      return true;
    }
    pushLog(`页面 overlay 注入失败：${error instanceof Error ? error.message : "未知错误"}`);
    return false;
  }
}

function isScriptableUrl(url = "") {
  return /^https?:\/\//.test(url) || /^file:\/\//.test(url);
}

async function updateActionBadge(text, color, title = "Recorda") {
  await chrome.action.setBadgeText({ text });
  await chrome.action.setBadgeBackgroundColor({ color });
  await chrome.action.setTitle({ title });
}

async function clearActionStatus() {
  await updateActionBadge("", "#020617", "Recorda");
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

async function notifyRecordingSetup() {
  if (!recordingState.activeTabId) {
    return;
  }

  try {
    await chrome.tabs.sendMessage(recordingState.activeTabId, {
      type: "OPEN_RECORDING_SETUP",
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

async function notifyRecordingError(message) {
  if (!recordingState.activeTabId) {
    return;
  }

  try {
    await chrome.tabs.sendMessage(recordingState.activeTabId, {
      type: "SET_RECORDING_ERROR",
      message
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

chrome.tabs.onActivated.addListener(({ tabId }) => {
  void chrome.tabs.get(tabId).then((tab) => {
    if (isScriptableUrl(tab.url) && recordingState.status !== "recording") {
      return clearActionStatus();
    }
    return null;
  }).catch(() => null);
});

chrome.tabs.onUpdated.addListener((_tabId, changeInfo, tab) => {
  if (changeInfo.status === "complete" && isScriptableUrl(tab.url) && recordingState.status !== "recording") {
    void clearActionStatus();
  }
});
