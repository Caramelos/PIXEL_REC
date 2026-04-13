const panelStatus = document.getElementById("panel-status");
const panelHint = document.getElementById("panel-hint");
const statusDot = document.getElementById("status-dot");
const pauseButton = document.getElementById("pause-recording");
const resumeButton = document.getElementById("resume-recording");
const stopButton = document.getElementById("stop-recording");
const overlayToggle = document.getElementById("overlay-toggle");
const undoAnnotation = document.getElementById("undo-annotation");
const annotationToggle = document.getElementById("annotation-toggle");
const annotationClear = document.getElementById("annotation-clear");
const panelTimer = document.getElementById("panel-timer");
const panelAnnotation = document.getElementById("panel-annotation");
const panelActiveTab = document.getElementById("panel-active-tab");
const panelLogs = document.getElementById("panel-logs");

let overlayVisible = true;
let currentState = { status: "idle", startedAt: null, annotationEnabled: false };
let timerHandle = null;

pauseButton.addEventListener("click", async () => {
  await chrome.runtime.sendMessage({ type: "POPUP_PAUSE_RECORDING" });
});

resumeButton.addEventListener("click", async () => {
  await chrome.runtime.sendMessage({ type: "POPUP_RESUME_RECORDING" });
});

stopButton.addEventListener("click", async () => {
  await chrome.runtime.sendMessage({ type: "POPUP_STOP_RECORDING" });
});

overlayToggle.addEventListener("click", async () => {
  overlayVisible = !overlayVisible;
  await chrome.runtime.sendMessage({
    type: "TOGGLE_IN_PAGE_OVERLAY",
    visible: overlayVisible
  });
});

undoAnnotation.addEventListener("click", async () => {
  await chrome.runtime.sendMessage({ type: "UNDO_ANNOTATION" });
});

annotationToggle.addEventListener("click", async () => {
  await chrome.runtime.sendMessage({
    type: "TOGGLE_ANNOTATION",
    enabled: !currentState.annotationEnabled
  });
});

annotationClear.addEventListener("click", async () => {
  await chrome.runtime.sendMessage({ type: "CLEAR_ANNOTATION" });
});

chrome.runtime.onMessage.addListener((message) => {
  if (message?.type === "RECORDING_STATE") {
    renderState(message.payload);
  }
});

void chrome.runtime.sendMessage({ type: "PANEL_READY" });
void bootstrap();

async function bootstrap() {
  const response = await chrome.runtime.sendMessage({ type: "GET_RECORDING_STATE" });

  if (response?.ok && response.state) {
    renderState(response.state);
  }
}

function renderState(state) {
  const nextState = state ?? currentState;
  currentState = nextState;
  panelStatus.textContent = nextState.status ?? "idle";
  panelAnnotation.textContent = nextState.annotationEnabled ? "标注开启" : "标注关闭";
  panelActiveTab.textContent = nextState.activeTabUrl || "unknown";
  panelLogs.textContent = Array.isArray(nextState.logs) && nextState.logs.length
    ? nextState.logs.join("\n")
    : "暂无日志";
  annotationToggle.textContent = nextState.annotationEnabled ? "关闭标注" : "开启标注";
  undoAnnotation.disabled = !nextState.annotationEnabled;
  pauseButton.disabled = nextState.status !== "recording";
  resumeButton.disabled = nextState.status !== "paused";
  syncTimer(nextState);

  if (nextState.status === "recording") {
    statusDot.classList.add("live");
    panelHint.textContent = nextState.mode === "desktop" ? "正在录制桌面或窗口。" : "正在录制当前标签页。";
  } else if (nextState.status === "countdown") {
    statusDot.classList.remove("live");
    panelHint.textContent = `将在 ${nextState.countdownSeconds ?? 3}s 后开始录制。`;
  } else if (nextState.status === "preparing") {
    statusDot.classList.remove("live");
    panelHint.textContent = "正在准备采集流。";
  } else if (nextState.status === "paused") {
    statusDot.classList.remove("live");
    panelHint.textContent = "录制已暂停。";
  } else if (nextState.status === "error") {
    statusDot.classList.remove("live");
    panelHint.textContent = nextState.lastError ?? "录制失败。";
  } else {
    statusDot.classList.remove("live");
    panelHint.textContent =
      nextState.lastDownload?.filename
        ? `最近导出：${nextState.lastDownload.filename}`
        : "等待录制开始。";
  }
}

function syncTimer(state) {
  if (timerHandle) {
    window.clearInterval(timerHandle);
    timerHandle = null;
  }

  if (state.status === "recording" && state.startedAt) {
    renderTimer(state.startedAt);
    timerHandle = window.setInterval(() => renderTimer(state.startedAt), 1000);
    return;
  }

  if (state.status === "paused" && state.startedAt) {
    renderTimer(state.startedAt);
    return;
  }

  if (state.status === "stopping") {
    panelTimer.textContent = "保存中";
    return;
  }

  panelTimer.textContent = "00:00";
}

function renderTimer(startedAt) {
  const elapsedSeconds = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
  const minutes = String(Math.floor(elapsedSeconds / 60)).padStart(2, "0");
  const seconds = String(elapsedSeconds % 60).padStart(2, "0");
  panelTimer.textContent = `${minutes}:${seconds}`;
}
