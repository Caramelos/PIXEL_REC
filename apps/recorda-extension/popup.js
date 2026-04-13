const modeSelect = document.getElementById("mode");
const countdownSelect = document.getElementById("countdown");
const includeAudioInput = document.getElementById("include-audio");
const includeMicInput = document.getElementById("include-mic");
const startButton = document.getElementById("start-button");
const pauseButton = document.getElementById("pause-button");
const resumeButton = document.getElementById("resume-button");
const stopButton = document.getElementById("stop-button");
const panelButton = document.getElementById("panel-button");
const annotationButton = document.getElementById("annotation-button");
const undoAnnotationButton = document.getElementById("undo-annotation-button");
const clearAnnotationButton = document.getElementById("clear-annotation-button");
const statusText = document.getElementById("status-text");
const statusHint = document.getElementById("status-hint");
const timerText = document.getElementById("timer-text");
const annotationState = document.getElementById("annotation-state");
const logsList = document.getElementById("logs-list");
const signedOutView = document.getElementById("signed-out-view");
const signedInView = document.getElementById("signed-in-view");
const loginGoogleButton = document.getElementById("login-google");
const loginSlackButton = document.getElementById("login-slack");
const loginAppleButton = document.getElementById("login-apple");
const loginEmailInput = document.getElementById("login-email");
const loginEmailSubmit = document.getElementById("login-email-submit");
const logoutButton = document.getElementById("logout-button");
const accountEmail = document.getElementById("account-email");
const accountProvider = document.getElementById("account-provider");
const summaryCapture = document.getElementById("summary-capture");
const summaryCamera = document.getElementById("summary-camera");
const summaryVoice = document.getElementById("summary-voice");
const summaryPrompt = document.getElementById("summary-prompt");
const faceStyleSelect = document.getElementById("face-style");
const faceIntensityInput = document.getElementById("face-intensity");
const facePositionSelect = document.getElementById("face-position");
const faceBlendInput = document.getElementById("face-blend");
const voiceModeSelect = document.getElementById("voice-mode");
const voicePresetSelect = document.getElementById("voice-preset");
const voiceStrengthInput = document.getElementById("voice-strength");
const voiceDenoiseInput = document.getElementById("voice-denoise");
const voiceDeEssInput = document.getElementById("voice-deess");
const voiceAutoLevelInput = document.getElementById("voice-autolevel");
const statusCapture = document.getElementById("status-capture");
const statusFace = document.getElementById("status-face");
const statusVoice = document.getElementById("status-voice");
const statusResource = document.getElementById("status-resource");
const promptVisibleInput = document.getElementById("prompt-visible");
const promptPositionSelect = document.getElementById("prompt-position");
const promptFontSizeInput = document.getElementById("prompt-font-size");
const promptOpacityInput = document.getElementById("prompt-opacity");
const promptAutoScrollInput = document.getElementById("prompt-auto-scroll");
const promptTextInput = document.getElementById("prompt-text");
const cameraEnabledInput = document.getElementById("camera-enabled");
const cameraSizeInput = document.getElementById("camera-size");
const cameraPositionSelect = document.getElementById("camera-position");
const cameraBackgroundSelect = document.getElementById("camera-background");
const cameraAccessorySelect = document.getElementById("camera-accessory");
const cameraMirroredInput = document.getElementById("camera-mirrored");
const STORAGE_KEY = "recordingState";
const toolButtons = Array.from(document.querySelectorAll("[data-tool]"));
const captureKindButtons = Array.from(document.querySelectorAll("[data-capture-kind]"));
let currentState = { status: "idle", startedAt: null, annotationEnabled: false, annotationTool: "pen", face: {}, voice: {}, prompt: {}, camera: {}, auth: {} };
let timerHandle = null;

loginGoogleButton.addEventListener("click", async () => {
  await signInWithProvider("google", "demo@recorda.app");
});

loginSlackButton.addEventListener("click", async () => {
  await signInWithProvider("slack", "workspace@recorda.app");
});

loginAppleButton.addEventListener("click", async () => {
  await signInWithProvider("apple", "creator@recorda.app");
});

loginEmailSubmit.addEventListener("click", async () => {
  await signInWithProvider("email", loginEmailInput.value.trim() || "demo@recorda.app");
});

logoutButton.addEventListener("click", async () => {
  appendLocalLog("点击了退出登录。");
  const nextState = {
    ...currentState,
    auth: {
      status: "signed-out",
      provider: null,
      email: ""
    }
  };
  renderState(nextState);
  await chrome.storage.local.set({ [STORAGE_KEY]: nextState });
  await safeSendRuntimeMessage({ type: "AUTH_SIGN_OUT" }, "退出登录");
});

startButton.addEventListener("click", async () => {
  appendLocalLog("点击了开始录制。");
  setPendingState("Preparing capture...");

  try {
    const response = await chrome.runtime.sendMessage({
      type: "POPUP_START_RECORDING",
      payload: {
        mode: modeSelect.value,
        countdown: Number(countdownSelect.value),
        includeAudio: includeAudioInput.checked,
        includeMic: includeMicInput.checked
      }
    });

    if (!response?.ok) {
      const errorText = response?.error ?? "Unable to start recording.";
      appendLocalLog(`开始录制失败：${errorText}`);
      setErrorState(errorText);
      return;
    }

    appendLocalLog("开始录制请求已发送。");
    renderState(response.state ?? { status: "preparing" });
  } catch (error) {
    const errorText = error instanceof Error ? error.message : "Popup failed to send start request.";
    appendLocalLog(`开始录制异常：${errorText}`);
    setErrorState(errorText);
  }
});

stopButton.addEventListener("click", async () => {
  appendLocalLog("点击了停止录制。");
  try {
    const response = await chrome.runtime.sendMessage({
      type: "POPUP_STOP_RECORDING"
    });

    if (!response?.ok) {
      const errorText = response?.error ?? "Unable to stop recording.";
      appendLocalLog(`停止录制失败：${errorText}`);
      setErrorState(errorText);
      return;
    }

    renderState({ status: "stopping" });
  } catch (error) {
    const errorText = error instanceof Error ? error.message : "Popup failed to send stop request.";
    appendLocalLog(`停止录制异常：${errorText}`);
    setErrorState(errorText);
  }
});

pauseButton.addEventListener("click", async () => {
  appendLocalLog("点击了暂停录制。");
  await safeSendRuntimeMessage({ type: "POPUP_PAUSE_RECORDING" }, "暂停录制");
});

resumeButton.addEventListener("click", async () => {
  appendLocalLog("点击了继续录制。");
  await safeSendRuntimeMessage({ type: "POPUP_RESUME_RECORDING" }, "继续录制");
});

panelButton.addEventListener("click", async () => {
  appendLocalLog("点击了打开控制窗。");
  await safeSendRuntimeMessage({ type: "OPEN_CONTROL_PANEL" }, "打开控制窗");
});

annotationButton.addEventListener("click", async () => {
  const nextValue = !currentState.annotationEnabled;
  appendLocalLog(`${nextValue ? "开启" : "关闭"}标注。`);
  await safeSendRuntimeMessage({
    type: "TOGGLE_ANNOTATION",
    enabled: nextValue
  }, "切换标注");
});

clearAnnotationButton.addEventListener("click", async () => {
  appendLocalLog("点击了清空标注。");
  await safeSendRuntimeMessage({ type: "CLEAR_ANNOTATION" }, "清空标注");
});

undoAnnotationButton.addEventListener("click", async () => {
  appendLocalLog("点击了撤销标注。");
  await safeSendRuntimeMessage({ type: "UNDO_ANNOTATION" }, "撤销标注");
});

toolButtons.forEach((button) => {
  button.addEventListener("click", async () => {
    appendLocalLog(`切换标注工具：${button.dataset.tool}`);
    await safeSendRuntimeMessage({
      type: "SET_ANNOTATION_TOOL",
      tool: button.dataset.tool
    }, "设置标注工具");
  });
});

[faceStyleSelect, faceIntensityInput, facePositionSelect, faceBlendInput].forEach((element) => {
  element.addEventListener("change", syncFaceSettings);
  element.addEventListener("input", syncFaceSettings);
});

[voiceModeSelect, voicePresetSelect, voiceStrengthInput, voiceDenoiseInput, voiceDeEssInput, voiceAutoLevelInput].forEach((element) => {
  element.addEventListener("change", syncVoiceSettings);
  element.addEventListener("input", syncVoiceSettings);
});

[promptVisibleInput, promptPositionSelect, promptFontSizeInput, promptOpacityInput, promptAutoScrollInput, promptTextInput].forEach((element) => {
  element.addEventListener("change", syncPromptSettings);
  element.addEventListener("input", syncPromptSettings);
});

[cameraEnabledInput, cameraSizeInput, cameraPositionSelect, cameraBackgroundSelect, cameraAccessorySelect, cameraMirroredInput].forEach((element) => {
  element.addEventListener("change", syncCameraSettings);
  element.addEventListener("input", syncCameraSettings);
});

captureKindButtons.forEach((button) => {
  button.addEventListener("click", () => {
    captureKindButtons.forEach((item) => item.classList.remove("active"));
    button.classList.add("active");
    const kind = button.dataset.captureKind;

    if (kind === "desktop") {
      modeSelect.value = "desktop";
    }

    if (kind === "tab") {
      modeSelect.value = "tab";
    }

    if (kind === "camera-only") {
      modeSelect.value = "desktop";
      cameraEnabledInput.checked = true;
      syncCameraSettings();
    }

    if (kind === "audio-only") {
      includeAudioInput.checked = true;
      includeMicInput.checked = true;
      cameraEnabledInput.checked = false;
      syncCameraSettings();
    }

    syncWorkspaceSummary({
      ...currentState,
      mode: modeSelect.value,
      includeAudio: includeAudioInput.checked,
      camera: {
        ...currentState.camera,
        enabled: cameraEnabledInput.checked
      }
    });
  });
});

chrome.runtime.onMessage.addListener((message) => {
  if (message?.type === "RECORDING_STATE") {
    renderState(message.payload);
  }
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === "local" && changes[STORAGE_KEY]?.newValue) {
    renderState(changes[STORAGE_KEY].newValue);
  }
});

void bootstrap();

async function bootstrap() {
  appendLocalLog("popup 已加载。");
  try {
    const stored = await chrome.storage.local.get(STORAGE_KEY);
    if (stored[STORAGE_KEY]) {
      renderState(stored[STORAGE_KEY]);
    }

    const response = await chrome.runtime.sendMessage({ type: "GET_RECORDING_STATE" });
    const logsResponse = await chrome.runtime.sendMessage({ type: "GET_RECORDING_LOGS" });

    if (response?.ok && response.state) {
      renderState(response.state);
    }

    if (logsResponse?.ok && logsResponse.logs) {
      renderLogs(logsResponse.logs);
    }
  } catch (error) {
    const errorText = error instanceof Error ? error.message : "Popup bootstrap failed.";
    appendLocalLog(`初始化异常：${errorText}`);
    setErrorState(errorText);
  }
}

function renderState(state) {
  const nextState = state ?? currentState;
  currentState = nextState;
  renderAuthState(nextState.auth ?? {});
  statusText.textContent = nextState.status ?? "idle";
  annotationState.textContent = nextState.annotationEnabled ? "标注开启" : "标注关闭";
  annotationButton.textContent = nextState.annotationEnabled ? "关闭标注" : "开启标注";
  undoAnnotationButton.disabled = !nextState.annotationEnabled;
  pauseButton.disabled = nextState.status !== "recording";
  resumeButton.disabled = nextState.status !== "paused";
  startButton.disabled = ["recording", "paused", "preparing", "countdown", "stopping"].includes(nextState.status);
  stopButton.disabled = ["idle"].includes(nextState.status);

  syncTimer(nextState);
  syncModuleUI(nextState);
  syncSystemStatus(nextState);
  syncPromptUI(nextState);
  syncCameraUI(nextState);
  syncAnnotationTools(nextState);
  syncCaptureKind(nextState);
  syncWorkspaceSummary(nextState);

  if (nextState.status === "recording") {
    statusHint.textContent = nextState.mode === "desktop" ? "正在录制桌面/窗口。" : "正在录制当前标签页。";
  } else if (nextState.status === "countdown") {
    statusHint.textContent = `将在 ${nextState.countdownSeconds ?? countdownSelect.value}s 后开始录制。`;
  } else if (nextState.status === "preparing") {
    statusHint.textContent = "正在打开录制流与控制窗口。";
  } else if (nextState.status === "paused") {
    statusHint.textContent = "录制已暂停，可继续或停止。";
  } else if (nextState.status === "stopping") {
    statusHint.textContent = "正在封装文件并准备下载。";
  } else if (nextState.status === "error") {
    statusHint.textContent = nextState.lastError ?? "录制失败。";
  } else {
    statusHint.textContent =
      nextState.lastDownload?.filename
        ? `最近导出：${nextState.lastDownload.filename}`
        : "还没有开始录制。";
  }

  if (Array.isArray(nextState.logs)) {
    renderLogs(nextState.logs);
  }
}

function renderAuthState(auth) {
  const signedIn = auth?.status === "signed-in";
  signedOutView.hidden = signedIn;
  signedInView.hidden = !signedIn;
  accountEmail.textContent = auth?.email || "demo@recorda.app";
  accountProvider.textContent = `Signed in with ${formatProvider(auth?.provider)}`;
  const accountAvatar = document.getElementById("account-avatar");
  if (accountAvatar) {
    accountAvatar.textContent = (auth?.email || "R").slice(0, 1).toUpperCase();
  }
}

function setPendingState(text) {
  statusText.textContent = "preparing";
  statusHint.textContent = text;
}

function setErrorState(text) {
  statusText.textContent = "error";
  statusHint.textContent = text;
}

function renderLogs(logs) {
  logsList.innerHTML = "";
  const items = logs.length > 0 ? logs : ["等待操作。"];

  items.forEach((line) => {
    const row = document.createElement("div");
    row.className = "log-line";
    row.textContent = line;
    logsList.appendChild(row);
  });
}

function appendLocalLog(message) {
  const currentItems = Array.from(logsList.querySelectorAll(".log-line")).map((node) => node.textContent).filter(Boolean);
  const nextItems = [`${new Date().toLocaleTimeString("zh-CN", { hour12: false })}  ${message}`, ...currentItems].slice(0, 12);
  renderLogs(nextItems);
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
    timerText.textContent = "保存中";
    return;
  }

  timerText.textContent = "00:00";
}

function renderTimer(startedAt) {
  const elapsedSeconds = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
  const minutes = String(Math.floor(elapsedSeconds / 60)).padStart(2, "0");
  const seconds = String(elapsedSeconds % 60).padStart(2, "0");
  timerText.textContent = `${minutes}:${seconds}`;
}

function syncFaceSettings() {
  const payload = {
    style: faceStyleSelect.value,
    intensity: Number(faceIntensityInput.value),
    position: facePositionSelect.value,
    blend: Number(faceBlendInput.value) / 100
  };
  applyLocalStatePatch({
    face: {
      ...currentState.face,
      ...payload
    }
  });
  safeSendRuntimeMessage({
    type: "UPDATE_FACE_SETTINGS",
    payload
  }, "更新面部处理设置");
}

function syncVoiceSettings() {
  const payload = {
    mode: voiceModeSelect.value,
    preset: voicePresetSelect.value,
    strength: Number(voiceStrengthInput.value),
    denoise: voiceDenoiseInput.checked,
    deEss: voiceDeEssInput.checked,
    autoLevel: voiceAutoLevelInput.checked
  };
  applyLocalStatePatch({
    voice: {
      ...currentState.voice,
      ...payload
    }
  });
  safeSendRuntimeMessage({
    type: "UPDATE_VOICE_SETTINGS",
    payload
  }, "更新声音处理设置");
}

function syncModuleUI(state) {
  if (state.face) {
    faceStyleSelect.value = state.face.style ?? faceStyleSelect.value;
    faceIntensityInput.value = String(state.face.intensity ?? faceIntensityInput.value);
    facePositionSelect.value = state.face.position ?? facePositionSelect.value;
    faceBlendInput.value = String(Math.round((state.face.blend ?? 0.7) * 100));
  }

  if (state.voice) {
    voiceModeSelect.value = state.voice.mode ?? voiceModeSelect.value;
    voicePresetSelect.value = state.voice.preset ?? voicePresetSelect.value;
    voiceStrengthInput.value = String(state.voice.strength ?? voiceStrengthInput.value);
    voiceDenoiseInput.checked = Boolean(state.voice.denoise);
    voiceDeEssInput.checked = Boolean(state.voice.deEss);
    voiceAutoLevelInput.checked = Boolean(state.voice.autoLevel);
  }
}

function syncPromptUI(state) {
  if (!state.prompt) {
    return;
  }

  promptVisibleInput.checked = Boolean(state.prompt.visible);
  promptPositionSelect.value = state.prompt.position ?? promptPositionSelect.value;
  promptFontSizeInput.value = String(state.prompt.fontSize ?? promptFontSizeInput.value);
  promptOpacityInput.value = String(Math.round((state.prompt.opacity ?? 0.92) * 100));
  promptAutoScrollInput.checked = Boolean(state.prompt.autoScroll);
  promptTextInput.value = state.prompt.text ?? promptTextInput.value;
}

function syncCameraUI(state) {
  if (!state.camera) {
    return;
  }

  cameraEnabledInput.checked = Boolean(state.camera.enabled);
  cameraSizeInput.value = String(Math.round((state.camera.size ?? 0.32) * 100));
  cameraPositionSelect.value = state.camera.position ?? cameraPositionSelect.value;
  cameraBackgroundSelect.value = state.camera.animeBackground ?? cameraBackgroundSelect.value;
  cameraAccessorySelect.value = state.camera.accessory ?? cameraAccessorySelect.value;
  cameraMirroredInput.checked = Boolean(state.camera.mirrored ?? true);
}

function syncAnnotationTools(state) {
  toolButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.tool === (state.annotationTool ?? "pen"));
  });
}

function syncCaptureKind(state) {
  let activeKind = state.mode === "tab" ? "tab" : "desktop";

  if (state.camera?.enabled && state.mode !== "tab") {
    activeKind = "camera-only";
  }

  if (state.includeAudio && !state.camera?.enabled && state.mode !== "tab" && state.status === "idle") {
    activeKind = activeKind;
  }

  captureKindButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.captureKind === activeKind);
  });
}

function syncSystemStatus(state) {
  statusCapture.textContent = `录屏引擎: ${formatEngineState(state.status)}`;
  statusFace.textContent = `面部引擎: ${state.face?.style ?? "pixar-lite"} / ${state.face?.intensity ?? 62}%`;
  statusVoice.textContent = `变声引擎: ${state.voice?.mode === "styled" ? state.voice?.preset : "原声模式"}`;
  statusResource.textContent = `资源占用: ${state.camera?.enabled ? "摄像头叠层开启" : state.prompt?.visible ? "本地叠层开启" : state.status === "recording" ? "工作中" : "正常"}`;
}

function syncWorkspaceSummary(state) {
  summaryCapture.textContent = state.mode === "tab" ? "当前标签页" : "屏幕 / 窗口";
  summaryCamera.textContent = state.camera?.enabled ? "已启用" : "未启用";
  summaryVoice.textContent = state.voice?.mode === "styled" ? state.voice?.preset : "原声模式";
  summaryPrompt.textContent = state.prompt?.visible ? "开启" : "关闭";
}

function formatEngineState(status) {
  if (status === "recording") return "录制中";
  if (status === "paused") return "已暂停";
  if (status === "preparing" || status === "countdown") return "准备中";
  if (status === "error") return "异常";
  return "待机";
}

function formatProvider(provider) {
  if (provider === "google") return "Google";
  if (provider === "slack") return "Slack";
  if (provider === "apple") return "Apple";
  return "Email";
}

function syncPromptSettings() {
  const payload = {
    visible: promptVisibleInput.checked,
    position: promptPositionSelect.value,
    fontSize: Number(promptFontSizeInput.value),
    opacity: Number(promptOpacityInput.value) / 100,
    autoScroll: promptAutoScrollInput.checked,
    text: promptTextInput.value
  };
  applyLocalStatePatch({
    prompt: {
      ...currentState.prompt,
      ...payload
    }
  });
  safeSendRuntimeMessage({
    type: "UPDATE_PROMPT_SETTINGS",
    payload
  }, "更新提词器设置");
}

function syncCameraSettings() {
  const payload = {
    enabled: cameraEnabledInput.checked,
    size: Number(cameraSizeInput.value) / 100,
    position: cameraPositionSelect.value,
    animeBackground: cameraBackgroundSelect.value,
    accessory: cameraAccessorySelect.value,
    mirrored: cameraMirroredInput.checked
  };
  applyLocalStatePatch({
    camera: {
      ...currentState.camera,
      ...payload
    }
  });
  safeSendRuntimeMessage({
    type: "UPDATE_CAMERA_SETTINGS",
    payload
  }, "更新人像画面设置");
}

function applyLocalStatePatch(patch) {
  currentState = {
    ...currentState,
    ...patch
  };
  renderState(currentState);
  void chrome.storage.local.set({ [STORAGE_KEY]: currentState });
}

async function signInWithProvider(provider, email) {
  appendLocalLog(`尝试使用 ${formatProvider(provider)} 登录。`);
  const nextState = {
    ...currentState,
    auth: {
      status: "signed-in",
      provider,
      email: email || "demo@recorda.app"
    }
  };

  renderState(nextState);
  await chrome.storage.local.set({ [STORAGE_KEY]: nextState });
  appendLocalLog("已进入本地工作区。");

  const response = await safeSendRuntimeMessage({
    type: "AUTH_SIGN_IN",
    provider,
    email
  }, "登录工作台");

  if (response?.state) {
    renderState(response.state);
  }
}

async function safeSendRuntimeMessage(payload, label) {
  try {
    const response = await chrome.runtime.sendMessage(payload);
    if (response?.ok === false) {
      const errorText = response.error ?? `${label}失败`;
      appendLocalLog(`${label}失败：${errorText}`);
      setErrorState(errorText);
      return null;
    }

    return response;
  } catch (error) {
    const errorText = error instanceof Error ? error.message : `${label}异常`;
    appendLocalLog(`${label}异常：${errorText}`);
    setErrorState(errorText);
    return null;
  }
}
