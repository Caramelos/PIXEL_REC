(() => {
const CONTENT_SCRIPT_VERSION = "0.1.17";

if (globalThis.__recordaContentScriptVersion === CONTENT_SCRIPT_VERSION) {
  return;
}

globalThis.__recordaContentScriptVersion = CONTENT_SCRIPT_VERSION;

let root = null;
let annotationCanvas = null;
let annotationContext = null;
let promptRoot = null;
let promptScrollTimer = null;
let cameraRoot = null;
let cameraVideo = null;
let cameraCanvas = null;
let cameraCanvasContext = null;
let cameraBg = null;
let cameraAccessory = null;
let cameraStream = null;
let cameraEffectFrame = null;
let pixelBufferCanvas = null;
let pixelBufferContext = null;
let effectWorkCanvas = null;
let effectWorkContext = null;
let isDragging = false;
let dragOffset = { x: 0, y: 0 };
let cameraDragging = false;
let cameraDragOffset = { x: 0, y: 0 };
let cameraResizing = false;
let cameraResizeStart = { x: 0, y: 0, size: 160 };
let annotationEnabled = false;
let drawing = false;
let annotationTool = "pen";
let penPanelVisible = false;
let draftShape = null;
let shapes = [];
let latestOverlayState = null;
let overlayTimerHandle = null;
let overlayHost = null;
let activeSlider = null;
let selectedCaptureSource = "tab";
let cameraLayoutState = {
  initialized: false,
  userAdjusted: false,
  width: null
};

const effectSettings = {
  smoothing: 75,
  whitening: 40,
  style: "none",
  intensity: 62,
  pixelSize: 10,
  background: "none",
  mirrored: false
};

const voiceSettings = {
  preset: "original",
  pitch: 50,
  speed: 50,
  strength: 48
};

const penSettings = {
  color: "#ff533c",
  size: 6
};

const RECORDING_OVERLAY_CRITICAL_CSS = `
  #recorda-overlay-root,
  #recorda-overlay-root * { box-sizing: border-box; }
  #recorda-overlay-root {
    position: fixed;
    inset: 0;
    z-index: 2147483647;
    display: none;
    pointer-events: none;
    color: var(--recorda-ink);
    font-family: var(--recorda-font);
  }
  #recorda-overlay-root.visible { display: block; }
  .recorda-pixel-stage {
    position: fixed;
    inset: 0;
    pointer-events: none;
    font-family: var(--recorda-font);
  }
  .recorda-page-scrim {
    position: fixed;
    inset: 0;
    background: transparent;
  }
  .recorda-loom-rail,
  .recorda-setup-card,
  .recorda-effects-panel,
  .recorda-right-toolbar,
  .recorda-left-toolbar,
  .recorda-stop-button,
  .recorda-bottom-status,
  .recorda-top-brand,
  .recorda-rec-time,
  .recorda-error-toast { pointer-events: auto; }
  #recorda-overlay-root[data-phase="setup"] .recorda-pixel-frame,
  #recorda-overlay-root[data-phase="setup"] .recorda-top-brand,
  #recorda-overlay-root[data-phase="setup"] .recorda-left-toolbar,
  #recorda-overlay-root[data-phase="setup"] .recorda-right-toolbar,
  #recorda-overlay-root[data-phase="setup"] .recorda-stop-button,
  #recorda-overlay-root[data-phase="setup"] .recorda-bottom-status,
  #recorda-overlay-root[data-phase="setup"] .recorda-error-toast { display: none; }
  #recorda-overlay-root[data-phase="recording"] .recorda-page-scrim,
  #recorda-overlay-root[data-phase="recording"] .recorda-loom-rail,
  #recorda-overlay-root[data-phase="recording"] .recorda-setup-card { display: none; }
  .recorda-loom-rail {
    position: fixed;
    left: 24px;
    top: 50%;
    display: grid;
    gap: 16px;
    justify-items: center;
    align-items: center;
    width: 56px;
    padding: 12px 8px;
    border: 4px solid var(--recorda-ink);
    background: #0b1220;
    color: #e2e8f0;
    box-shadow: 4px 4px 0 #000;
    transform: translateY(-50%);
  }
  .recorda-loom-rail button {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    border: 0;
    background: transparent;
    color: inherit;
    cursor: pointer;
    font: 700 14px/1 var(--recorda-font);
  }
  .recorda-loom-rail button:first-child {
    border: 2px solid rgba(255,255,255,0.18);
    background: rgba(0,242,255,0.12);
  }
  .recorda-loom-rail button:first-child span {
    width: 14px;
    height: 14px;
    background: var(--recorda-red);
  }
  .recorda-loom-rail strong {
    color: var(--recorda-cyan);
    font: 700 8px/1.5 var(--recorda-font);
  }
  .recorda-loom-rail i {
    width: 34px;
    height: 1px;
    background: rgba(255,255,255,0.15);
  }
  .recorda-setup-card {
    position: fixed;
    top: 118px;
    right: 40px;
    display: block;
    width: 304px;
    padding: 16px;
    border: 4px solid var(--recorda-ink);
    background:
      linear-gradient(rgba(2, 6, 23, 0.035) 1px, transparent 1px),
      linear-gradient(90deg, rgba(2, 6, 23, 0.035) 1px, transparent 1px),
      #f8fafc;
    background-size: 16px 16px, 16px 16px, auto;
    color: #020617;
    box-shadow: 6px 6px 0 #000;
  }
  .recorda-setup-card header {
    display: grid;
    grid-template-columns: 32px 1fr;
    gap: 16px;
    align-items: center;
    margin-bottom: 14px;
  }
  .recorda-setup-card button {
    font-family: var(--recorda-font);
    cursor: pointer;
  }
  .recorda-setup-card header > button {
    width: 32px;
    height: 32px;
    border: 3px solid var(--recorda-ink);
    background: #fff;
    box-shadow: 3px 3px 0 #000;
  }
  .recorda-setup-tabs {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 6px;
    height: 44px;
    padding: 4px;
    border: 3px solid var(--recorda-ink);
    background: #e2e8f0;
    box-shadow: 3px 3px 0 #000;
  }
  .recorda-setup-tabs button {
    border: 0;
    background: transparent;
  }
  .recorda-setup-tabs .is-active {
    background: #fff;
    color: #2563eb;
    box-shadow: 0 0 0 2px var(--recorda-cyan);
  }
  .recorda-setup-kicker {
    margin: 0 0 12px;
    color: var(--recorda-red);
    font: 8px/1.6 var(--recorda-font);
    letter-spacing: 0.18em;
  }
  .recorda-setup-row {
    display: grid;
    grid-template-columns: 26px 1fr auto;
    align-items: center;
    gap: 12px;
    width: 100%;
    min-height: 46px;
    margin-top: 10px;
    padding: 0 14px;
    border: 3px solid var(--recorda-ink);
    background: #c7f2ff;
    color: #020617;
    box-shadow: 3px 3px 0 #000;
    text-align: left;
  }
  .recorda-setup-row strong {
    overflow: hidden;
    font: 700 8px/1.6 var(--recorda-font);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .recorda-setup-row b {
    min-width: 34px;
    padding: 7px 8px;
    border: 2px solid var(--recorda-ink);
    background: var(--recorda-red);
    color: #fff;
    font: 700 8px/1 var(--recorda-font);
    text-align: center;
  }
  .recorda-toggle-row[data-enabled="true"] b { background: #25865c; }
  .recorda-setup-start {
    width: 100%;
    min-height: 46px;
    margin-top: 16px;
    border: 4px solid var(--recorda-ink);
    background: #ff533c;
    color: #fff;
    box-shadow: 4px 4px 0 #000;
    font: 700 8px/1.5 var(--recorda-font);
  }
  .recorda-setup-card small {
    display: block;
    margin-top: 12px;
    color: #64748b;
    font: 700 7px/1.7 var(--recorda-font);
    text-align: center;
  }
  .recorda-setup-card footer {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 12px;
    margin-top: 18px;
  }
  .recorda-setup-card footer button {
    display: grid;
    gap: 6px;
    place-items: center;
    min-height: 56px;
    border: 3px solid var(--recorda-ink);
    background: #fff;
    color: #020617;
    box-shadow: 3px 3px 0 #000;
    font: 700 14px/1.2 var(--recorda-font);
  }
  .recorda-setup-card footer span {
    color: #64748b;
    font-size: 6px;
  }
  .recorda-effects-panel[hidden],
  .recorda-panel-section[hidden] { display: none; }
`;

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "PING_CONTENT_SCRIPT") {
    sendResponse({ ok: true });
    return true;
  }

  if (message?.type === "SET_RECORDING_OVERLAY") {
    ensureOverlay();
    if (message.visible) {
      root.classList.add("visible");
      root.dataset.phase = "recording";
      updateOverlayState(message.state);
    } else {
      root.classList.remove("visible");
    }
  }

  if (message?.type === "OPEN_RECORDING_SETUP") {
    ensureOverlay();
    root.classList.add("visible");
    root.dataset.phase = "setup";
    updateOverlayState(message.state);
  }

  if (message?.type === "SET_RECORDING_ERROR") {
    ensureOverlay();
    root.classList.add("visible");
    renderOverlayError(message.message ?? "Recorda start failed.");
  }

  if (message?.type === "SET_ANNOTATION_MODE") {
    ensureAnnotationLayer();
    annotationEnabled = Boolean(message.enabled);
    annotationCanvas.classList.toggle("active", annotationEnabled);
    updateAnnotationButton();
  }

  if (message?.type === "SET_ANNOTATION_TOOL") {
    annotationTool = message.tool ?? "pen";
    updateToolButtons();
  }

  if (message?.type === "CLEAR_ANNOTATIONS") {
    clearAnnotations();
  }

  if (message?.type === "UNDO_ANNOTATION") {
    undoAnnotation();
  }

  if (message?.type === "SET_PROMPT_STATE") {
    ensurePromptLayer();
    renderPrompt(message.payload);
  }

  if (message?.type === "SET_CAMERA_STATE") {
    ensureCameraLayer();
    void renderCamera(message.payload);
  }

  sendResponse({ ok: true });
  return false;
});

function ensureOverlay() {
  if (root) {
    return;
  }

  document.querySelectorAll("#recorda-shadow-host, #recorda-overlay-root").forEach((node) => {
    node.remove();
  });

  overlayHost = document.createElement("div");
  overlayHost.id = "recorda-shadow-host";
  overlayHost.style.position = "fixed";
  overlayHost.style.inset = "0";
  overlayHost.style.zIndex = "2147483647";
  overlayHost.style.pointerEvents = "none";

  const shadowRoot = overlayHost.attachShadow({ mode: "open" });
  const variables = document.createElement("style");
  variables.textContent = `
    :host {
      --recorda-ink: #020617;
      --recorda-panel: #0f172a;
      --recorda-paper: #f8fafc;
      --recorda-blue: #a3d9f8;
      --recorda-cyan: #00f2ff;
      --recorda-red: #ac2b00;
      --recorda-green: #22c55e;
      --recorda-muted: #94a3b8;
      --recorda-font: "Courier New", monospace;
    }
  `;
  const stylesheet = document.createElement("style");
  stylesheet.textContent = RECORDING_OVERLAY_CRITICAL_CSS;
  shadowRoot.append(variables, stylesheet);
  void fetch(chrome.runtime.getURL("content.css"))
    .then((response) => (response.ok ? response.text() : ""))
    .then((css) => {
      if (css) {
        stylesheet.textContent = css;
      }
    })
    .catch(() => {
      stylesheet.textContent = RECORDING_OVERLAY_CRITICAL_CSS;
    });

  root = document.createElement("div");
  root.id = "recorda-overlay-root";
  root.innerHTML = `
    <section class="recorda-pixel-stage" aria-label="Recorda recording overlay">
      <div class="recorda-page-scrim"></div>

      <aside class="recorda-loom-rail" aria-label="Recorda quick controls">
        <button id="recorda-quick-timer" type="button" title="Timer"><span></span></button>
        <strong id="recorda-quick-status">REC</strong>
        <button id="recorda-quick-pause" type="button" title="Pause">Ⅱ</button>
        <button id="recorda-quick-undo" type="button" title="Undo">↶</button>
        <button id="recorda-quick-clear" type="button" title="Delete">⌫</button>
        <i></i>
        <button id="recorda-quick-camera" type="button" title="Camera">▰</button>
      </aside>

      <section class="recorda-setup-card" id="recorda-setup-card" aria-label="Recorda setup">
        <header>
          <button id="recorda-setup-close" type="button" aria-label="Close">×</button>
          <div class="recorda-setup-tabs" aria-label="Recording source">
            <button class="is-active" type="button" data-capture-source="tab" title="Current tab">▣</button>
            <button type="button" data-capture-source="desktop" title="Window or screen">▧</button>
            <button type="button" data-capture-source="camera" title="Camera only">⌂</button>
          </div>
        </header>
        <p class="recorda-setup-kicker">PIXEL_REC_PRO</p>
        <div class="recorda-setup-row">
          <span>▦</span>
          <strong>WINDOW_CAPTURE</strong>
        </div>
        <button class="recorda-setup-row recorda-toggle-row" id="recorda-camera-toggle" type="button" data-enabled="false">
          <span>▱</span>
          <strong>NO_CAMERA</strong>
          <b>Off</b>
        </button>
        <button class="recorda-setup-row recorda-toggle-row" id="recorda-mic-toggle" type="button" data-enabled="false">
          <span>♩</span>
          <strong>MIC_MUTED</strong>
          <b>Off</b>
        </button>
        <button class="recorda-setup-start" id="recorda-setup-start" type="button">START_RECORDING</button>
        <small>MINIMAL_OVERLAY · CURRENT_TAB</small>
        <footer>
          <button id="recorda-setup-effects" type="button">▣<span>VIDEO_FX</span></button>
          <button id="recorda-setup-blur" type="button">◎<span>FILTERS</span></button>
          <button id="recorda-setup-more" type="button">♩<span>VOICE_FX</span></button>
        </footer>
      </section>

      <div class="recorda-pixel-frame">
        <span class="recorda-corner recorda-corner--tl"></span>
        <span class="recorda-corner recorda-corner--tr"></span>
        <span class="recorda-corner recorda-corner--bl"></span>
        <span class="recorda-corner recorda-corner--br"></span>
        <div class="recorda-rec-time" id="recorda-rec-time">00:00:00</div>
      </div>

      <div class="recorda-top-brand" id="recorda-overlay-drag">
        <strong>PIXEL_REC_PRO</strong>
        <span class="recorda-rec-dot"></span>
        <span class="recorda-signal">
          <i></i><i></i><i class="dim"></i>
        </span>
      </div>

      <aside class="recorda-left-toolbar" aria-label="Annotation tools">
        <button data-tool="pen" id="recorda-pen-tool" title="Pen board">✎</button>
        <button data-tool="eraser" id="recorda-eraser-tool" title="Eraser">⌫</button>
        <button id="recorda-undo-tool" title="Undo annotation">↶</button>
        <button id="recorda-clear-tool" title="Clear annotations">⌧</button>
        <div class="recorda-pen-panel" id="recorda-pen-panel" hidden>
          <strong>PEN_BOARD</strong>
          <div class="recorda-pen-colors" aria-label="Pen colors">
            <button data-pen-color="#ff533c" class="is-selected" style="--pen-color:#ff533c" title="Red"></button>
            <button data-pen-color="#00f2ff" style="--pen-color:#00f2ff" title="Cyan"></button>
            <button data-pen-color="#ffd166" style="--pen-color:#ffd166" title="Yellow"></button>
          </div>
          <label>TIP <b id="recorda-pen-size-value">4px</b></label>
          <div class="recorda-pen-sizes">
            <button data-pen-size="3">S</button>
            <button data-pen-size="6" class="is-selected">M</button>
            <button data-pen-size="10">L</button>
          </div>
        </div>
      </aside>

      <aside class="recorda-right-toolbar" aria-label="Recording controls">
        <button id="recorda-open-effects" title="Video effects">▣</button>
        <button id="recorda-open-voice" title="Voice">♩</button>
        <span></span>
        <button id="recorda-overlay-annotation" title="Annotation">⚙</button>
      </aside>

      <button class="recorda-stop-button" id="recorda-overlay-stop" type="button" title="Stop recording">
        <span></span>
      </button>

      <section class="recorda-effects-panel" id="recorda-effects-panel" hidden>
        <header>
          <button id="recorda-panel-back" type="button">‹ BACK</button>
          <strong id="recorda-panel-title">EFFECTS_PANEL</strong>
        </header>
        <div class="recorda-panel-body">
          <div class="recorda-panel-section" data-panel="effects">
            <h3>◎ BEAUTY_CONTROLS</h3>
            <label>SMOOTHING <b id="recorda-smoothing-value">75%</b></label>
            <div class="recorda-slider" data-slider="smoothing" role="slider" tabindex="0" aria-label="Smoothing" aria-valuemin="0" aria-valuemax="100" aria-valuenow="75"><i style="left:75%"></i></div>
            <label>WHITENING <b id="recorda-whitening-value">40%</b></label>
            <div class="recorda-slider" data-slider="whitening" role="slider" tabindex="0" aria-label="Whitening" aria-valuemin="0" aria-valuemax="100" aria-valuenow="40"><i style="left:40%"></i></div>
            <h3>▰ STYLE_FILTERS</h3>
            <div class="recorda-style-grid recorda-style-grid--four">
              <button data-face-style="none" class="is-selected">NONE</button>
              <button data-face-style="anime">ANIME</button>
              <button data-face-style="pixel">PIXEL</button>
              <button data-face-style="beauty">美颜</button>
            </div>
            <label>EFFECT_INTENSITY <b id="recorda-effect-value">62%</b></label>
            <div class="recorda-slider" data-slider="intensity" role="slider" tabindex="0" aria-label="Effect intensity" aria-valuemin="0" aria-valuemax="100" aria-valuenow="62"><i style="left:62%"></i></div>
            <div class="recorda-pixel-controls" id="recorda-pixel-controls" hidden>
              <label>PIXEL_GRAIN <b id="recorda-pixel-value">10px</b></label>
              <div class="recorda-slider" data-slider="pixelSize" role="slider" tabindex="0" aria-label="Pixel grain" aria-valuemin="0" aria-valuemax="100" aria-valuenow="10"><i style="left:10%"></i></div>
            </div>
            <div class="recorda-camera-look-controls" id="recorda-camera-look-controls">
              <h3>▱ CAMERA_LOOK</h3>
              <div class="recorda-style-grid recorda-style-grid--four">
                <button data-camera-bg="none" class="is-selected">NONE</button>
                <button data-camera-bg="clean">CLEAN</button>
                <button data-camera-bg="cream">CREAM</button>
                <button data-camera-bg="noir">NOIR</button>
              </div>
            </div>
            <button class="recorda-mirror-toggle" id="recorda-mirror-toggle" type="button" data-mirrored="false">MIRROR: OFF</button>
          </div>
          <div class="recorda-panel-section" data-panel="voice" hidden>
            <h3>PRESETS</h3>
            <div class="recorda-voice-grid">
              <button data-voice-preset="original" class="is-selected">ORIGINAL</button>
              <button data-voice-preset="cute">CUTE</button>
              <button data-voice-preset="deep">DEEP</button>
              <button data-voice-preset="robot">ROBOT</button>
            </div>
            <label>PITCH <b id="recorda-pitch-value">+0</b></label>
            <div class="recorda-slider recorda-slider--cyan" data-slider="pitch" role="slider" tabindex="0" aria-label="Pitch" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50"><i style="left:50%"></i></div>
            <label>SPEED <b id="recorda-speed-value">1.0x</b></label>
            <div class="recorda-slider recorda-slider--cyan" data-slider="speed" role="slider" tabindex="0" aria-label="Speed" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50"><i style="left:50%"></i></div>
            <label>STRENGTH <b id="recorda-strength-value">48%</b></label>
            <div class="recorda-slider recorda-slider--cyan" data-slider="strength" role="slider" tabindex="0" aria-label="Voice strength" aria-valuemin="0" aria-valuemax="100" aria-valuenow="48"><i style="left:48%"></i></div>
            <output class="recorda-voice-status" id="recorda-voice-status">VOICE: ORIGINAL / +0 / 1.00x / 48%</output>
            <button class="recorda-preview-audio" type="button">▷ PREVIEW_AUDIO</button>
          </div>
        </div>
        <footer>
          <button class="recorda-apply-button" type="button">APPLY</button>
          <button class="recorda-reset-button" type="button">RESET</button>
        </footer>
      </section>

      <div class="recorda-bottom-status">
        <span><i></i> STABLE_STREAM</span>
        <span>1080P/60</span>
        <span>▦ 2.4GB / 128GB</span>
      </div>

      <div class="recorda-error-toast" id="recorda-error-toast" hidden>
        <strong>REC_START_ERROR</strong>
        <span id="recorda-error-message">Recorda start failed.</span>
      </div>
    </section>
  `;

  shadowRoot.appendChild(root);
  document.documentElement.appendChild(overlayHost);

  const dragHandle = root.querySelector("#recorda-overlay-drag");
  dragHandle.addEventListener("mousedown", startDragging);
  root.querySelector("#recorda-setup-close").addEventListener("click", hideRecordaRoot);
  root.querySelector("#recorda-setup-start").addEventListener("click", startRecordingFromSetup);
  root.querySelector("#recorda-camera-toggle").addEventListener("click", toggleSetupSwitch);
  root.querySelector("#recorda-mic-toggle").addEventListener("click", toggleSetupSwitch);
  root.querySelector("#recorda-setup-effects").addEventListener("click", () => setSetupPanelMode("effects"));
  root.querySelector("#recorda-setup-blur").addEventListener("click", () => setSetupPanelMode("effects"));
  root.querySelector("#recorda-setup-more").addEventListener("click", () => setSetupPanelMode("voice"));
  root.querySelector("#recorda-overlay-annotation").addEventListener("click", toggleAnnotation);
  root.querySelector("#recorda-overlay-stop").addEventListener("click", stopRecordingFromOverlay);
  root.querySelector("#recorda-open-effects").addEventListener("click", () => setPanelMode("effects"));
  root.querySelector("#recorda-open-voice").addEventListener("click", () => setPanelMode("voice"));
  root.querySelector("#recorda-panel-back").addEventListener("click", hideSettingsPanel);
  root.querySelectorAll("[data-capture-source]").forEach((button) => {
    button.addEventListener("click", () => selectCaptureSource(button.dataset.captureSource));
  });
  root.querySelector("#recorda-quick-timer").addEventListener("click", () => setQuickStatus("3S"));
  root.querySelector("#recorda-quick-pause").addEventListener("click", toggleQuickPause);
  root.querySelector("#recorda-quick-undo").addEventListener("click", undoAnnotation);
  root.querySelector("#recorda-quick-clear").addEventListener("click", clearAnnotations);
  root.querySelector("#recorda-quick-camera").addEventListener("click", toggleCameraFromQuickBar);
  initSettingsControls();
  root.querySelectorAll("[data-tool]").forEach((button) => {
    button.addEventListener("click", () => setTool(button.dataset.tool));
  });
  root.querySelector("#recorda-undo-tool").addEventListener("click", undoAnnotation);
  root.querySelector("#recorda-clear-tool").addEventListener("click", clearAnnotations);
  root.querySelectorAll("[data-pen-color]").forEach((button) => {
    button.addEventListener("click", () => setPenColor(button.dataset.penColor));
  });
  root.querySelectorAll("[data-pen-size]").forEach((button) => {
    button.addEventListener("click", () => setPenSize(Number(button.dataset.penSize)));
  });
  window.addEventListener("mousemove", onDragging);
  window.addEventListener("mouseup", stopDragging);
  window.addEventListener("mousemove", onSliderDrag);
  window.addEventListener("mouseup", stopSliderDrag);
  overlayTimerHandle = window.setInterval(refreshOverlayTimer, 1000);
  renderEffectSettings();
  renderVoiceSettings();
}

function hideRecordaRoot() {
  if (root) {
    root.classList.remove("visible");
  }
}

function toggleSetupSwitch(event) {
  const button = event.currentTarget;
  const enabled = button.dataset.enabled !== "true";
  button.dataset.enabled = String(enabled);
  const value = button.querySelector("b");
  if (value) {
    value.textContent = enabled ? "On" : "Off";
  }
  button.classList.add("is-pulsing");
  window.setTimeout(() => button.classList.remove("is-pulsing"), 220);

  if (button.id === "recorda-camera-toggle") {
    const label = button.querySelector("strong");
    if (label) {
      label.textContent = enabled ? "CAMERA_ON" : "NO_CAMERA";
    }
    void updateCameraPreview({ enabled });
  }

  if (button.id === "recorda-mic-toggle") {
    const label = button.querySelector("strong");
    if (label) {
      label.textContent = enabled ? "MACBOOK_MIC" : "MIC_MUTED";
    }
    if (enabled) {
      void requestMicPermission();
    }
    void updateVoiceRuntime({ muted: !enabled });
  }
}

async function requestMicPermission() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true
      },
      video: false
    });
    stream.getTracks().forEach((track) => track.stop());
    setQuickStatus("MIC");
  } catch {
    updateSetupToggle("recorda-mic-toggle", false);
    setQuickStatus("DENY");
  }
}

async function startRecordingFromSetup() {
  if (!root) {
    return;
  }

  const cameraToggle = root.querySelector("#recorda-camera-toggle");
  const micToggle = root.querySelector("#recorda-mic-toggle");
  root.dataset.phase = "recording";
  const response = await chrome.runtime.sendMessage({
    type: "START_TAB_RECORDING",
    payload: {
      mode: selectedCaptureSource === "desktop" ? "desktop" : "tab",
      includeCamera: cameraToggle?.dataset.enabled === "true",
      includeMic: micToggle?.dataset.enabled === "true"
    }
  });
  if (response?.ok === false) {
    root.dataset.phase = "setup";
    renderOverlayError(response.error ?? "Recording start failed.");
  }
}

function selectCaptureSource(source) {
  selectedCaptureSource = source ?? "tab";
  root.querySelectorAll("[data-capture-source]").forEach((button) => {
    button.classList.toggle("is-active", button.dataset.captureSource === selectedCaptureSource);
  });
  root.querySelector(".recorda-setup-tabs .is-active")?.classList.remove("is-active");
  root.querySelector(`[data-capture-source="${selectedCaptureSource}"]`)?.classList.add("is-active");
  const label = root.querySelector(".recorda-setup-row strong");
  if (label) {
    label.textContent = selectedCaptureSource === "desktop" ? "WINDOW_OR_SCREEN" : selectedCaptureSource === "camera" ? "CAMERA_ONLY" : "CURRENT_TAB";
  }
  setQuickStatus(selectedCaptureSource.toUpperCase().slice(0, 4));
  if (selectedCaptureSource === "camera") {
    updateSetupToggle("recorda-camera-toggle", true);
    void updateCameraPreview({ enabled: true });
  }
}

function setSetupPanelMode(mode) {
  if (!root) {
    return;
  }

  root.dataset.phase = "setup";
  setPanelMode(mode);
}

function setQuickStatus(text) {
  const node = root?.querySelector("#recorda-quick-status");
  if (!node) {
    return;
  }
  node.textContent = text;
  window.setTimeout(() => {
    if (node.textContent === text && latestOverlayState?.status !== "recording") {
      node.textContent = "REC";
    }
  }, 900);
}

function toggleQuickPause() {
  if (latestOverlayState?.status === "recording") {
    void chrome.runtime.sendMessage({ type: "POPUP_PAUSE_RECORDING" });
    setQuickStatus("PAUS");
    return;
  }
  if (latestOverlayState?.status === "paused") {
    void chrome.runtime.sendMessage({ type: "POPUP_RESUME_RECORDING" });
    setQuickStatus("PLAY");
    return;
  }
  setQuickStatus("IDLE");
}

function toggleCameraFromQuickBar() {
  const toggle = root?.querySelector("#recorda-camera-toggle");
  const enabled = toggle?.dataset.enabled !== "true";
  updateSetupToggle("recorda-camera-toggle", enabled);
  void updateCameraPreview({ enabled });
  setQuickStatus(enabled ? "CAM" : "NO");
}

function updateOverlayState(state) {
  latestOverlayState = state ?? latestOverlayState;
  const status = state?.status ?? "idle";
  root.dataset.status = status;
  refreshOverlayTimer();

  if (state?.face) {
    effectSettings.style = normalizeFaceStyle(state.face.style ?? effectSettings.style);
    effectSettings.intensity = state.face.intensity ?? effectSettings.intensity;
    renderEffectSettings();
  }

  if (state?.voice) {
    voiceSettings.preset = state.voice.mode === "original" ? "original" : state.voice.preset ?? voiceSettings.preset;
    voiceSettings.strength = state.voice.strength ?? voiceSettings.strength;
    renderVoiceSettings();
  }

  if (state?.camera) {
    effectSettings.background = normalizeCameraLook(state.camera.animeBackground ?? effectSettings.background);
    updateSetupToggle("recorda-camera-toggle", Boolean(state.camera.enabled));
    renderEffectSettings();
  }

  updateSetupToggle("recorda-mic-toggle", Boolean(state?.includeMic));

  updateAnnotationButton();
  updateToolButtons();
}

function renderOverlayError(message) {
  if (!root) {
    return;
  }

  const toast = root.querySelector("#recorda-error-toast");
  const messageNode = root.querySelector("#recorda-error-message");
  if (!toast || !messageNode) {
    return;
  }

  messageNode.textContent = message;
  toast.hidden = false;
}

function refreshOverlayTimer() {
  if (!root) {
    return;
  }

  const time = root.querySelector("#recorda-rec-time");
  if (time) {
    time.textContent = formatOverlayTime(latestOverlayState);
  }
}

function startDragging(event) {
  if (!root) {
    return;
  }

  isDragging = true;
  const rect = root.getBoundingClientRect();
  dragOffset = {
    x: event.clientX - rect.left,
    y: event.clientY - rect.top
  };
}

function onDragging(event) {
  if (!isDragging || !root) {
    return;
  }

  root.style.left = `${event.clientX - dragOffset.x}px`;
  root.style.top = `${event.clientY - dragOffset.y}px`;
  root.style.right = "auto";
}

function stopDragging() {
  isDragging = false;
}

function ensureCameraLayer() {
  if (cameraRoot) {
    return;
  }

  cameraRoot = document.createElement("div");
  cameraRoot.id = "recorda-camera-root";
  cameraRoot.innerHTML = `
    <div class="recorda-camera__bg" data-theme="none"></div>
    <video class="recorda-camera__video" autoplay muted playsinline></video>
    <canvas class="recorda-camera__canvas"></canvas>
    <div class="recorda-camera__accessory" data-accessory="none"></div>
    <button class="recorda-camera__resize" type="button" title="Resize speaker camera">↘</button>
  `;
  document.documentElement.appendChild(cameraRoot);

  cameraBg = cameraRoot.querySelector(".recorda-camera__bg");
  cameraVideo = cameraRoot.querySelector(".recorda-camera__video");
  cameraCanvas = cameraRoot.querySelector(".recorda-camera__canvas");
  cameraCanvasContext = cameraCanvas.getContext("2d", { alpha: false });
  cameraAccessory = cameraRoot.querySelector(".recorda-camera__accessory");
  const resizeHandle = cameraRoot.querySelector(".recorda-camera__resize");

  cameraRoot.addEventListener("mousedown", startCameraDragging);
  resizeHandle.addEventListener("mousedown", startCameraResizing);
  window.addEventListener("mousemove", onCameraDragging);
  window.addEventListener("mousemove", onCameraResizing);
  window.addEventListener("mouseup", stopCameraDragging);
  window.addEventListener("mouseup", stopCameraResizing);
}

function ensureAnnotationLayer() {
  if (annotationCanvas) {
    resizeAnnotationCanvas();
    return;
  }

  annotationCanvas = document.createElement("canvas");
  annotationCanvas.id = "recorda-annotation-layer";
  annotationContext = annotationCanvas.getContext("2d");
  document.documentElement.appendChild(annotationCanvas);
  resizeAnnotationCanvas();
  window.addEventListener("resize", resizeAnnotationCanvas);

  annotationCanvas.addEventListener("mousedown", onAnnotationStart);
  annotationCanvas.addEventListener("mousemove", onAnnotationMove);
  window.addEventListener("mouseup", onAnnotationStop);
}

function resizeAnnotationCanvas() {
  if (!annotationCanvas || !annotationContext) {
    return;
  }

  const snapshot = structuredCloneSafe(shapes);
  annotationCanvas.width = window.innerWidth;
  annotationCanvas.height = window.innerHeight;
  annotationContext.lineCap = "round";
  annotationContext.lineJoin = "round";
  shapes = snapshot;
  redrawShapes();
}

function toggleAnnotation() {
  annotationEnabled = !annotationEnabled;
  chrome.runtime.sendMessage({
    type: "TOGGLE_ANNOTATION",
    enabled: annotationEnabled
  });
  updateAnnotationButton();
}

function updateAnnotationButton() {
  if (!root) {
    return;
  }

  const button = root.querySelector("#recorda-overlay-annotation");
  button.classList.toggle("is-active", annotationEnabled);
  button.title = annotationEnabled ? "Annotation on" : "Annotation off";
}

function updateToolButtons() {
  if (!root) {
    return;
  }

  root.querySelectorAll("[data-tool]").forEach((button) => {
    button.classList.toggle("is-active", button.dataset.tool === annotationTool);
  });
  const panel = root.querySelector("#recorda-pen-panel");
  if (panel) {
    panel.hidden = !penPanelVisible;
  }
  root.querySelectorAll("[data-pen-color]").forEach((button) => {
    button.classList.toggle("is-selected", button.dataset.penColor === penSettings.color);
  });
  root.querySelectorAll("[data-pen-size]").forEach((button) => {
    button.classList.toggle("is-selected", Number(button.dataset.penSize) === penSettings.size);
  });
  setText("#recorda-pen-size-value", `${penSettings.size}px`);
}

function setTool(tool) {
  annotationTool = tool ?? "pen";
  penPanelVisible = annotationTool === "pen" ? !penPanelVisible : false;
  annotationEnabled = true;
  ensureAnnotationLayer();
  annotationCanvas.classList.add("active");
  chrome.runtime.sendMessage({
    type: "SET_ANNOTATION_TOOL",
    tool: annotationTool
  });
  chrome.runtime.sendMessage({
    type: "TOGGLE_ANNOTATION",
    enabled: true
  });
  updateToolButtons();
}

function setPenColor(color) {
  penSettings.color = color ?? penSettings.color;
  penPanelVisible = true;
  annotationTool = "pen";
  updateToolButtons();
}

function setPenSize(size) {
  penSettings.size = Math.max(2, Math.min(14, Number.isFinite(size) ? size : penSettings.size));
  penPanelVisible = true;
  annotationTool = "pen";
  updateToolButtons();
}

function setPanelMode(mode) {
  if (!root) {
    return;
  }

  root.querySelector("#recorda-effects-panel").hidden = false;
  root.querySelectorAll("[data-panel]").forEach((panel) => {
    panel.hidden = panel.dataset.panel !== mode;
  });
  root.querySelector("#recorda-open-effects").classList.toggle("is-active", mode === "effects");
  root.querySelector("#recorda-open-voice").classList.toggle("is-active", mode === "voice");
  root.querySelector("#recorda-panel-title").textContent = mode === "voice" ? "VOICE_EFFECTS" : "EFFECTS_PANEL";
  renderEffectSettings();
  renderVoiceSettings();
}

function hideSettingsPanel() {
  if (!root) {
    return;
  }

  root.querySelector("#recorda-effects-panel").hidden = true;
  root.querySelector("#recorda-open-effects").classList.remove("is-active");
  root.querySelector("#recorda-open-voice").classList.remove("is-active");
}

function initSettingsControls() {
  root.querySelectorAll("[data-face-style]").forEach((button) => {
    button.addEventListener("click", () => selectFaceStyle(button.dataset.faceStyle));
  });
  root.querySelectorAll("[data-camera-bg]").forEach((button) => {
    button.addEventListener("click", () => selectCameraBackground(button.dataset.cameraBg));
  });
  root.querySelector("#recorda-mirror-toggle")?.addEventListener("click", toggleCameraMirror);
  root.querySelectorAll("[data-voice-preset]").forEach((button) => {
    button.addEventListener("click", () => selectVoicePreset(button.dataset.voicePreset));
  });
  root.querySelectorAll("[data-slider]").forEach((slider) => {
    slider.addEventListener("mousedown", startSliderDrag);
    slider.addEventListener("click", updateSliderFromEvent);
    slider.addEventListener("keydown", onSliderKeydown);
  });
  root.querySelector(".recorda-preview-audio")?.addEventListener("click", previewVoiceEffect);
  root.querySelector(".recorda-apply-button")?.addEventListener("click", applyCurrentPanelSettings);
  root.querySelector(".recorda-reset-button")?.addEventListener("click", resetCurrentPanelSettings);
}

function selectFaceStyle(style) {
  effectSettings.style = normalizeFaceStyle(style);
  renderEffectSettings();
  updateSetupToggle("recorda-camera-toggle", true);
  void updateCameraPreview({ enabled: true });
  void chrome.runtime.sendMessage({
    type: "UPDATE_FACE_SETTINGS",
    payload: {
      style: mapFaceStyleToRuntime(effectSettings.style),
      intensity: effectSettings.intensity
    }
  });
}

function selectCameraBackground(background) {
  effectSettings.background = normalizeCameraLook(background);
  renderEffectSettings();
  void updateCameraPreview({});
}

function toggleCameraMirror() {
  effectSettings.mirrored = !effectSettings.mirrored;
  renderEffectSettings();
  void updateCameraPreview({});
}

function selectVoicePreset(preset) {
  voiceSettings.preset = preset ?? "original";
  renderVoiceSettings();
  void updateVoiceRuntime({});
}

function renderEffectSettings() {
  if (!root) {
    return;
  }

  setSliderValue("smoothing", effectSettings.smoothing);
  setSliderValue("whitening", effectSettings.whitening);
  setSliderValue("intensity", effectSettings.intensity);
  setSliderValue("pixelSize", effectSettings.pixelSize);
  setText("#recorda-smoothing-value", `${effectSettings.smoothing}%`);
  setText("#recorda-whitening-value", `${effectSettings.whitening}%`);
  setText("#recorda-effect-value", `${effectSettings.intensity}%`);
  setText("#recorda-pixel-value", `${formatPixelGrain(effectSettings.pixelSize)}px`);
  const pixelControls = root.querySelector("#recorda-pixel-controls");
  if (pixelControls) {
    pixelControls.hidden = effectSettings.style !== "pixel";
  }
  const lookControls = root.querySelector("#recorda-camera-look-controls");
  if (lookControls) {
    lookControls.hidden = effectSettings.style !== "none";
  }

  root.querySelectorAll("[data-face-style]").forEach((button) => {
    button.classList.toggle("is-selected", button.dataset.faceStyle === effectSettings.style);
  });
  root.querySelectorAll("[data-camera-bg]").forEach((button) => {
    button.classList.toggle("is-selected", button.dataset.cameraBg === effectSettings.background);
  });
  const mirrorToggle = root.querySelector("#recorda-mirror-toggle");
  if (mirrorToggle) {
    mirrorToggle.dataset.mirrored = String(effectSettings.mirrored);
    mirrorToggle.textContent = effectSettings.mirrored ? "MIRROR: ON" : "MIRROR: OFF";
  }
  applyCameraEffects();
}

function renderVoiceSettings() {
  if (!root) {
    return;
  }

  setSliderValue("pitch", voiceSettings.pitch);
  setSliderValue("speed", voiceSettings.speed);
  setSliderValue("strength", voiceSettings.strength);
  setText("#recorda-pitch-value", formatPitch(voiceSettings.pitch));
  setText("#recorda-speed-value", formatSpeed(voiceSettings.speed));
  setText("#recorda-strength-value", `${voiceSettings.strength}%`);
  setText("#recorda-voice-status", `VOICE: ${voiceSettings.preset.toUpperCase()} / ${formatPitch(voiceSettings.pitch)} / ${formatSpeed(voiceSettings.speed)} / ${voiceSettings.strength}%`);
  root.querySelectorAll("[data-voice-preset]").forEach((button) => {
    button.classList.toggle("is-selected", button.dataset.voicePreset === voiceSettings.preset);
  });
}

function setSliderValue(name, value) {
  const slider = root?.querySelector(`[data-slider="${name}"]`);
  if (!slider) {
    return;
  }

  const normalized = clampPercent(value);
  slider.dataset.value = String(normalized);
  slider.setAttribute("aria-valuenow", String(normalized));
  slider.style.setProperty("--recorda-slider-value", `${normalized}%`);
  const knob = slider.querySelector("i");
  if (knob) {
    knob.style.left = `${normalized}%`;
  }
}

function startSliderDrag(event) {
  activeSlider = event.currentTarget;
  activeSlider.classList.add("is-dragging");
  updateSliderFromEvent(event);
}

function onSliderDrag(event) {
  if (!activeSlider) {
    return;
  }
  updateSliderFromEvent({ currentTarget: activeSlider, clientX: event.clientX, preventDefault: () => {} });
}

function stopSliderDrag() {
  if (!activeSlider) {
    return;
  }
  const sliderName = activeSlider.dataset.slider;
  activeSlider.classList.remove("is-dragging");
  activeSlider = null;
  void syncSettingsForSlider(sliderName);
}

function updateSliderFromEvent(event) {
  event.preventDefault();
  const slider = event.currentTarget;
  const rect = slider.getBoundingClientRect();
  const value = clampPercent(Math.round(((event.clientX - rect.left) / rect.width) * 100));
  applySliderValue(slider.dataset.slider, value);
}

function onSliderKeydown(event) {
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") {
    return;
  }

  event.preventDefault();
  const name = event.currentTarget.dataset.slider;
  const current = Number(event.currentTarget.dataset.value ?? 50);
  const next = clampPercent(current + (event.key === "ArrowRight" ? 5 : -5));
  applySliderValue(name, next);
  void syncSettingsForSlider(name);
}

function applySliderValue(name, value) {
  if (!name) {
    return;
  }

  if (name in effectSettings) {
    effectSettings[name] = value;
    renderEffectSettings();
    if (name === "intensity" || name === "pixelSize" || name === "smoothing" || name === "whitening") {
      applyCameraEffects();
    }
    return;
  }

  if (name in voiceSettings) {
    voiceSettings[name] = value;
    renderVoiceSettings();
  }
}

async function syncSettingsForSlider(name = activeSlider?.dataset.slider) {
  if (!name) {
    return;
  }

  if (name in effectSettings) {
    await chrome.runtime.sendMessage({
      type: "UPDATE_FACE_SETTINGS",
      payload: {
        style: mapFaceStyleToRuntime(effectSettings.style),
        intensity: effectSettings.intensity,
        smoothing: effectSettings.smoothing,
        whitening: effectSettings.whitening,
        pixelSize: effectSettings.pixelSize
      }
    });
    await updateCameraPreview({});
    return;
  }

  if (name in voiceSettings) {
    await updateVoiceRuntime({});
  }
}

async function updateCameraPreview(patch) {
  ensureCameraLayer();
  const currentEnabled = root?.querySelector("#recorda-camera-toggle")?.dataset.enabled === "true";
  const payload = {
    enabled: patch.enabled ?? currentEnabled,
    size: latestOverlayState?.camera?.size ?? 0.32,
    position: latestOverlayState?.camera?.position ?? "left-bottom",
    animeBackground: effectSettings.background,
    accessory: "none",
    shape: "circle",
    mirrored: effectSettings.mirrored,
    ...patch
  };
  await renderCamera(payload);
  await chrome.runtime.sendMessage({
    type: "UPDATE_CAMERA_SETTINGS",
    payload
  });
}

function applyCameraEffects() {
  if (!cameraRoot || !cameraVideo) {
    return;
  }

  const intensity = clampPercent(effectSettings.intensity);
  const smooth = clampPercent(effectSettings.smoothing);
  const whiten = clampPercent(effectSettings.whitening);
  const pixelGrain = formatPixelGrain(effectSettings.pixelSize);
  cameraRoot.dataset.faceStyle = effectSettings.style;
  cameraRoot.style.setProperty("--recorda-effect-intensity", String(intensity / 100));
  cameraRoot.style.setProperty("--recorda-pixel-grain", `${pixelGrain}px`);
  cameraRoot.style.setProperty("--recorda-pixel-opacity", String(effectSettings.style === "pixel" ? Math.max(0.18, intensity / 100) : 0));
  cameraRoot.style.setProperty("--recorda-pixel-scale", String(effectSettings.style === "pixel" ? 1 + (pixelGrain / 36) * 0.28 : 1));
  cameraVideo.style.filter = buildCameraFilter(effectSettings.style, intensity, smooth, whiten);
  if (cameraCanvas) {
    cameraCanvas.style.filter = effectSettings.style === "pixel" ? "none" : buildCameraFilter(effectSettings.style, intensity, smooth, whiten);
  }
}

function buildCameraFilter(style, intensity, smooth, whiten) {
  const amount = intensity / 100;
  const brightness = 1 + (whiten / 100) * 0.34;
  const smoothBlur = (smooth / 100) * 1.15;
  const cameraLook = style === "none" ? ` ${buildCameraLookFilter(effectSettings.background)}` : "";

  if (style === "pixel") {
    return `contrast(${1 + amount * 0.58}) saturate(${0.95 + amount * 0.65}) brightness(${brightness})`;
  }

  if (style === "beauty") {
    return `saturate(${1 + amount * 0.16}) contrast(${1 - amount * 0.08}) brightness(${brightness}) blur(${smoothBlur * 1.2}px)`;
  }

  if (style === "none") {
    return `saturate(1.04) contrast(${1 - (smooth / 100) * 0.07}) brightness(${brightness}) blur(${smoothBlur * 0.55}px)${cameraLook}`;
  }

  return `saturate(${1.05 + amount * 0.45}) contrast(${1.02 + amount * 0.16}) brightness(${brightness}) hue-rotate(${Math.round(amount * -4)}deg)`;
}

function buildCameraLookFilter(look) {
  switch (look) {
    case "clean":
      return "saturate(1.16) contrast(1.04) brightness(1.04)";
    case "cream":
      return "sepia(0.14) saturate(1.18) brightness(1.06) hue-rotate(-4deg)";
    case "noir":
      return "grayscale(0.72) contrast(1.2) brightness(0.98)";
    default:
      return "";
  }
}

async function updateVoiceRuntime(patch) {
  await chrome.runtime.sendMessage({
    type: "UPDATE_VOICE_SETTINGS",
    payload: {
      mode: voiceSettings.preset === "original" ? "original" : "styled",
      preset: voiceSettings.preset,
      pitch: voiceSettings.pitch,
      speed: voiceSettings.speed,
      strength: voiceSettings.strength,
      ...patch
    }
  });
}

function updateSetupToggle(id, enabled) {
  const button = root?.querySelector(`#${id}`);
  if (!button) {
    return;
  }

  button.dataset.enabled = String(enabled);
  const value = button.querySelector("b");
  if (value) {
    value.textContent = enabled ? "On" : "Off";
  }
  const label = button.querySelector("strong");
  if (label && id === "recorda-camera-toggle") {
    label.textContent = enabled ? "CAMERA_ON" : "NO_CAMERA";
  }
  if (label && id === "recorda-mic-toggle") {
    label.textContent = enabled ? "MACBOOK_MIC" : "MIC_MUTED";
  }
}

function previewVoiceEffect() {
  const button = root?.querySelector(".recorda-preview-audio");
  if (!button) {
    return;
  }

  button.textContent = `✓ ${voiceSettings.preset.toUpperCase()}_${voiceSettings.strength}%`;
  window.setTimeout(() => {
    button.textContent = "▷ PREVIEW_AUDIO";
  }, 900);
  playVoicePreviewTone();
  void updateVoiceRuntime({});
}

function playVoicePreviewTone() {
  const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextConstructor) {
    return;
  }

  const context = new AudioContextConstructor();
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  const baseFrequency = voiceSettings.preset === "deep" ? 160 : voiceSettings.preset === "cute" ? 420 : voiceSettings.preset === "robot" ? 260 : 220;
  oscillator.type = voiceSettings.preset === "robot" ? "square" : "sine";
  oscillator.frequency.value = baseFrequency + (voiceSettings.pitch - 50) * 4;
  gain.gain.setValueAtTime(0.0001, context.currentTime);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.02, voiceSettings.strength / 900), context.currentTime + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.28);
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start();
  oscillator.stop(context.currentTime + 0.3);
  window.setTimeout(() => void context.close(), 420);
}

function applyCurrentPanelSettings() {
  void chrome.runtime.sendMessage({
    type: "LOG_EVENT",
    message: `已应用视频 ${effectSettings.style}/${effectSettings.intensity}% 与声音 ${voiceSettings.preset}/${voiceSettings.strength}% 设置。`
  });
}

function resetCurrentPanelSettings() {
  const activePanel = root?.querySelector(".recorda-panel-section:not([hidden])")?.dataset.panel ?? "effects";

  if (activePanel === "voice") {
    voiceSettings.preset = "original";
    voiceSettings.pitch = 50;
    voiceSettings.speed = 50;
    voiceSettings.strength = 48;
    renderVoiceSettings();
    void updateVoiceRuntime({});
    return;
  }

  effectSettings.smoothing = 75;
  effectSettings.whitening = 40;
  effectSettings.style = "none";
  effectSettings.intensity = 62;
  effectSettings.pixelSize = 10;
  effectSettings.background = "none";
  effectSettings.mirrored = false;
  renderEffectSettings();
  void updateCameraPreview({ enabled: true });
  void chrome.runtime.sendMessage({
    type: "UPDATE_FACE_SETTINGS",
    payload: {
      style: mapFaceStyleToRuntime(effectSettings.style),
      intensity: effectSettings.intensity,
      smoothing: effectSettings.smoothing,
      whitening: effectSettings.whitening,
      pixelSize: effectSettings.pixelSize
    }
  });
}

function setText(selector, value) {
  const node = root?.querySelector(selector);
  if (node) {
    node.textContent = value;
  }
}

function clampPercent(value) {
  return Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
}

function normalizeFaceStyle(style) {
  if (style === "pixar-lite" || style === "disney" || style === "beauty") {
    return "beauty";
  }
  if (style === "pixel") {
    return "pixel";
  }
  if (style === "none") {
    return "none";
  }
  return "anime";
}

function mapFaceStyleToRuntime(style) {
  if (style === "beauty") {
    return "pixar-lite";
  }
  return style ?? "none";
}

function normalizeCameraLook(look) {
  if (look === "warm") {
    return "cream";
  }
  if (look === "film") {
    return "noir";
  }
  if (look === "clean" || look === "cream" || look === "noir") {
    return look;
  }
  return "none";
}

function formatPitch(value) {
  const pitch = Math.round(((value - 50) / 50) * 12);
  return pitch >= 0 ? `+${pitch}` : String(pitch);
}

function formatSpeed(value) {
  const speed = (0.75 + (value / 100) * 0.5).toFixed(2);
  return `${speed}x`;
}

function formatPixelGrain(value) {
  return Math.round(4 + (clampPercent(value) / 100) * 24);
}

function stopRecordingFromOverlay() {
  chrome.runtime.sendMessage({ type: "POPUP_STOP_RECORDING" });
}

function formatOverlayTime(state) {
  if (!state?.startedAt || state.status !== "recording") {
    return "00:00:00";
  }

  const elapsedSeconds = Math.max(0, Math.floor((Date.now() - state.startedAt) / 1000));
  const hours = String(Math.floor(elapsedSeconds / 3600)).padStart(2, "0");
  const minutes = String(Math.floor((elapsedSeconds % 3600) / 60)).padStart(2, "0");
  const seconds = String(elapsedSeconds % 60).padStart(2, "0");
  return `${hours}:${minutes}:${seconds}`;
}

function onAnnotationStart(event) {
  if (!annotationEnabled || !annotationContext) {
    return;
  }

  drawing = true;

  if (annotationTool === "rectangle" || annotationTool === "arrow") {
    draftShape = {
      tool: annotationTool,
      startX: event.clientX,
      startY: event.clientY,
      endX: event.clientX,
      endY: event.clientY
    };
  } else {
    draftShape = {
      tool: annotationTool,
      points: [{ x: event.clientX, y: event.clientY }],
      color: penSettings.color,
      size: annotationTool === "eraser" ? Math.max(14, penSettings.size * 2) : penSettings.size
    };
  }
}

function onAnnotationMove(event) {
  if (!drawing || !annotationContext || !draftShape) {
    return;
  }

  if (draftShape.points) {
    draftShape.points.push({ x: event.clientX, y: event.clientY });
  } else {
    draftShape.endX = event.clientX;
    draftShape.endY = event.clientY;
  }

  redrawShapes();
  drawShape(draftShape);
}

function onAnnotationStop() {
  if (drawing && draftShape) {
    shapes.push(structuredCloneSafe(draftShape));
    draftShape = null;
    redrawShapes();
  }

  drawing = false;
}

function clearAnnotations() {
  ensureAnnotationLayer();
  shapes = [];
  draftShape = null;
  redrawShapes();
}

function undoAnnotation() {
  ensureAnnotationLayer();
  shapes.pop();
  draftShape = null;
  redrawShapes();
}

function redrawShapes() {
  if (!annotationContext || !annotationCanvas) {
    return;
  }

  annotationContext.clearRect(0, 0, annotationCanvas.width, annotationCanvas.height);
  shapes.forEach(drawShape);
}

function drawShape(shape) {
  if (!annotationContext) {
    return;
  }

  if (shape.tool === "pen" || shape.tool === "highlighter" || shape.tool === "eraser") {
    const points = shape.points ?? [];
    if (points.length < 2) {
      return;
    }

    annotationContext.save();
    if (shape.tool === "eraser") {
      annotationContext.globalCompositeOperation = "destination-out";
      annotationContext.strokeStyle = "rgba(0, 0, 0, 1)";
    } else {
      annotationContext.globalCompositeOperation = "source-over";
      annotationContext.strokeStyle = shape.tool === "highlighter" ? "rgba(255, 235, 120, 0.65)" : shape.color ?? penSettings.color;
    }
    annotationContext.lineWidth = shape.tool === "highlighter" ? 12 : shape.size ?? penSettings.size;
    annotationContext.beginPath();
    annotationContext.moveTo(points[0].x, points[0].y);
    points.slice(1).forEach((point) => annotationContext.lineTo(point.x, point.y));
    annotationContext.stroke();
    annotationContext.restore();
    return;
  }

  if (shape.tool === "rectangle") {
    annotationContext.save();
    annotationContext.strokeStyle = "#7e8df2";
    annotationContext.lineWidth = 4;
    annotationContext.strokeRect(shape.startX, shape.startY, shape.endX - shape.startX, shape.endY - shape.startY);
    annotationContext.restore();
    return;
  }

  if (shape.tool === "arrow") {
    annotationContext.save();
    annotationContext.strokeStyle = "#f29ab2";
    annotationContext.fillStyle = "#f29ab2";
    annotationContext.lineWidth = 4;
    annotationContext.beginPath();
    annotationContext.moveTo(shape.startX, shape.startY);
    annotationContext.lineTo(shape.endX, shape.endY);
    annotationContext.stroke();
    drawArrowHead(shape.startX, shape.startY, shape.endX, shape.endY);
    annotationContext.restore();
  }
}

function drawArrowHead(startX, startY, endX, endY) {
  const angle = Math.atan2(endY - startY, endX - startX);
  const size = 12;
  annotationContext.beginPath();
  annotationContext.moveTo(endX, endY);
  annotationContext.lineTo(endX - size * Math.cos(angle - Math.PI / 6), endY - size * Math.sin(angle - Math.PI / 6));
  annotationContext.lineTo(endX - size * Math.cos(angle + Math.PI / 6), endY - size * Math.sin(angle + Math.PI / 6));
  annotationContext.closePath();
  annotationContext.fill();
}

function ensurePromptLayer() {
  if (promptRoot) {
    return;
  }

  promptRoot = document.createElement("div");
  promptRoot.id = "recorda-prompt-root";
  document.documentElement.appendChild(promptRoot);
}

function renderPrompt(payload) {
  if (!promptRoot || !payload) {
    return;
  }

  promptRoot.style.display = payload.visible ? "block" : "none";
  promptRoot.textContent = payload.text ?? "";
  promptRoot.style.fontSize = `${payload.fontSize ?? 18}px`;
  promptRoot.style.opacity = String(payload.opacity ?? 0.92);
  promptRoot.style.left = "auto";
  promptRoot.style.right = "24px";
  promptRoot.style.top = "24px";
  promptRoot.style.transform = "none";

  if (payload.position === "left") {
    promptRoot.style.left = "24px";
    promptRoot.style.right = "auto";
  }

  if (payload.position === "top") {
    promptRoot.style.left = "50%";
    promptRoot.style.right = "auto";
    promptRoot.style.transform = "translateX(-50%)";
  }

  window.clearInterval(promptScrollTimer);
  promptScrollTimer = null;

  if (payload.autoScroll && payload.visible) {
    promptScrollTimer = window.setInterval(() => {
      promptRoot.scrollTop += 1;
    }, 80);
  } else {
    promptRoot.scrollTop = 0;
  }
}

async function renderCamera(payload) {
  if (!cameraRoot || !cameraVideo || !cameraBg || !cameraAccessory) {
    return;
  }

  const enabled = Boolean(payload?.enabled);
  cameraRoot.style.display = enabled ? "block" : "none";

  if (!enabled) {
    stopCameraEffectLoop();
    stopCameraStream();
    return;
  }

  applyCameraLayout(payload);
  cameraBg.dataset.theme = payload?.animeBackground ?? "none";
  cameraAccessory.dataset.accessory = payload?.accessory ?? "none";
  cameraRoot.style.setProperty("--recorda-camera-mirror", payload?.mirrored === true ? "-1" : "1");
  applyCameraEffects();

  if (!cameraStream) {
    try {
      cameraStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 720 },
          height: { ideal: 720 }
        },
        audio: false
      });
      cameraVideo.srcObject = cameraStream;
      await cameraVideo.play().catch(() => {});
      startCameraEffectLoop();
      chrome.runtime.sendMessage({
        type: "LOG_EVENT",
        message: "摄像头权限已获取，人像画面已启用。"
      });
    } catch (error) {
      chrome.runtime.sendMessage({
        type: "LOG_EVENT",
        message: `摄像头开启失败：${error instanceof Error ? error.message : "未知错误"}`
      });
    }
  } else {
    startCameraEffectLoop();
  }
}

function applyCameraLayout(payload) {
  if (cameraLayoutState.userAdjusted) {
    return;
  }
  if (cameraLayoutState.initialized && !payload?.forceLayout) {
    return;
  }
  const size = Math.round(Math.max(0.18, Math.min(0.52, payload?.size ?? 0.32)) * 420);
  cameraRoot.style.width = `${size}px`;
  cameraRoot.style.left = "auto";
  cameraRoot.style.right = "24px";
  cameraRoot.style.top = "auto";
  cameraRoot.style.bottom = "24px";
  cameraRoot.style.transform = "none";

  switch (payload?.position) {
    case "left-top":
      cameraRoot.style.left = "24px";
      cameraRoot.style.right = "auto";
      cameraRoot.style.top = "24px";
      cameraRoot.style.bottom = "auto";
      break;
    case "right-top":
      cameraRoot.style.top = "24px";
      cameraRoot.style.bottom = "auto";
      break;
    case "left-bottom":
      cameraRoot.style.left = "24px";
      cameraRoot.style.right = "auto";
      break;
    case "center":
      cameraRoot.style.left = "50%";
      cameraRoot.style.top = "50%";
      cameraRoot.style.right = "auto";
      cameraRoot.style.bottom = "auto";
      cameraRoot.style.transform = "translate(-50%, -50%)";
      break;
    default:
      break;
  }
  cameraLayoutState.initialized = true;
  cameraLayoutState.width = size;
}

function startCameraDragging(event) {
  if (!cameraRoot) {
    return;
  }
  if (event.target?.closest?.(".recorda-camera__resize")) {
    return;
  }

  cameraDragging = true;
  const rect = cameraRoot.getBoundingClientRect();
  cameraDragOffset = {
    x: event.clientX - rect.left,
    y: event.clientY - rect.top
  };
}

function onCameraDragging(event) {
  if (!cameraDragging || !cameraRoot) {
    return;
  }

  cameraRoot.style.left = `${event.clientX - cameraDragOffset.x}px`;
  cameraRoot.style.top = `${event.clientY - cameraDragOffset.y}px`;
  cameraRoot.style.right = "auto";
  cameraRoot.style.bottom = "auto";
  cameraRoot.style.transform = "none";
  cameraLayoutState.userAdjusted = true;
}

function stopCameraDragging() {
  cameraDragging = false;
}

function startCameraResizing(event) {
  if (!cameraRoot) {
    return;
  }

  event.preventDefault();
  event.stopPropagation();
  cameraResizing = true;
  const rect = cameraRoot.getBoundingClientRect();
  cameraResizeStart = {
    x: event.clientX,
    y: event.clientY,
    size: rect.width
  };
}

function onCameraResizing(event) {
  if (!cameraResizing || !cameraRoot) {
    return;
  }

  const delta = Math.max(event.clientX - cameraResizeStart.x, event.clientY - cameraResizeStart.y);
  const size = Math.max(96, Math.min(360, cameraResizeStart.size + delta));
  cameraRoot.style.width = `${size}px`;
  cameraLayoutState.userAdjusted = true;
  cameraLayoutState.width = size;
}

function stopCameraResizing() {
  cameraResizing = false;
}

function startCameraEffectLoop() {
  if (cameraEffectFrame || !cameraCanvas || !cameraCanvasContext || !cameraVideo) {
    return;
  }

  pixelBufferCanvas ??= document.createElement("canvas");
  pixelBufferContext ??= pixelBufferCanvas.getContext("2d", { alpha: false });
  const draw = () => {
    renderCameraFrame();
    cameraEffectFrame = requestAnimationFrame(draw);
  };
  cameraEffectFrame = requestAnimationFrame(draw);
}

function stopCameraEffectLoop() {
  if (cameraEffectFrame) {
    cancelAnimationFrame(cameraEffectFrame);
    cameraEffectFrame = null;
  }
}

function renderCameraFrame() {
  if (!cameraCanvas || !cameraCanvasContext || !cameraVideo || cameraVideo.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
    return;
  }

  const rect = cameraCanvas.getBoundingClientRect();
  const size = Math.max(96, Math.round(rect.width * Math.min(2, window.devicePixelRatio || 1)));
  if (cameraCanvas.width !== size || cameraCanvas.height !== size) {
    cameraCanvas.width = size;
    cameraCanvas.height = size;
  }

  const ctx = cameraCanvasContext;
  const source = getVideoCoverSource(cameraVideo);
  ctx.save();
  ctx.clearRect(0, 0, size, size);
  if (effectSettings.mirrored) {
    ctx.translate(size, 0);
    ctx.scale(-1, 1);
  }

  if (effectSettings.style === "pixel" && pixelBufferCanvas && pixelBufferContext) {
    renderPixelAvatarFrame(ctx, source, size);
  } else if (effectSettings.style === "anime" || effectSettings.style === "beauty") {
    renderAnimeFrame(ctx, source, size, effectSettings.style);
  } else {
    ctx.imageSmoothingEnabled = true;
    ctx.filter = buildCameraFilter(effectSettings.style, effectSettings.intensity, effectSettings.smoothing, effectSettings.whitening);
    ctx.drawImage(cameraVideo, source.x, source.y, source.width, source.height, 0, 0, size, size);
  }

  ctx.restore();
}

function renderAnimeFrame(ctx, source, size, style) {
  effectWorkCanvas ??= document.createElement("canvas");
  effectWorkContext ??= effectWorkCanvas.getContext("2d", { alpha: false, willReadFrequently: true });
  if (!effectWorkContext) {
    return;
  }

  const amount = clampPercent(effectSettings.intensity) / 100;
  const sampleSize = Math.max(96, Math.round(size * (0.45 + amount * 0.35)));
  effectWorkCanvas.width = sampleSize;
  effectWorkCanvas.height = sampleSize;
  effectWorkContext.imageSmoothingEnabled = true;
  effectWorkContext.filter = buildCameraFilter(style, effectSettings.intensity, effectSettings.smoothing, effectSettings.whitening);
  effectWorkContext.drawImage(cameraVideo, source.x, source.y, source.width, source.height, 0, 0, sampleSize, sampleSize);

  const frame = effectWorkContext.getImageData(0, 0, sampleSize, sampleSize);
  posterizeFrame(frame.data, style === "beauty" ? 7 : 4, style === "beauty" ? amount * 0.35 : amount);
  addSketchEdges(frame.data, sampleSize, sampleSize, style === "beauty" ? amount * 0.18 : amount);
  effectWorkContext.putImageData(frame, 0, 0);

  ctx.imageSmoothingEnabled = false;
  ctx.filter = "none";
  ctx.drawImage(effectWorkCanvas, 0, 0, sampleSize, sampleSize, 0, 0, size, size);
  if (style === "anime") {
    drawCartoonFaceGuides(ctx, size, amount, style);
  }
}

function renderPixelAvatarFrame(ctx, source, size) {
  const grain = formatPixelGrain(effectSettings.pixelSize);
  const amount = clampPercent(effectSettings.intensity) / 100;
  const blockCount = Math.max(10, Math.round(34 - grain * 0.7));
  const sampleSize = blockCount;
  pixelBufferCanvas.width = sampleSize;
  pixelBufferCanvas.height = sampleSize;
  pixelBufferContext.imageSmoothingEnabled = false;
  pixelBufferContext.filter = buildCameraFilter("pixel", effectSettings.intensity, effectSettings.smoothing, effectSettings.whitening);
  pixelBufferContext.drawImage(cameraVideo, source.x, source.y, source.width, source.height, 0, 0, sampleSize, sampleSize);

  const frame = pixelBufferContext.getImageData(0, 0, sampleSize, sampleSize);
  blockifyFrame(frame.data, amount);
  pixelBufferContext.putImageData(frame, 0, 0);

  ctx.imageSmoothingEnabled = false;
  ctx.filter = "none";
  ctx.drawImage(pixelBufferCanvas, 0, 0, sampleSize, sampleSize, 0, 0, size, size);
  drawBlockAvatarOverlay(ctx, size, blockCount, amount);
}

function posterizeFrame(data, levels, amount) {
  const step = 255 / Math.max(2, levels - 1);
  for (let index = 0; index < data.length; index += 4) {
    data[index] = blendChannel(data[index], Math.round(data[index] / step) * step, amount);
    data[index + 1] = blendChannel(data[index + 1], Math.round(data[index + 1] / step) * step, amount);
    data[index + 2] = blendChannel(data[index + 2], Math.round(data[index + 2] / step) * step, amount);
  }
}

function addSketchEdges(data, width, height, amount) {
  const copy = new Uint8ClampedArray(data);
  const threshold = 26 + amount * 48;
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const index = (y * width + x) * 4;
      const right = index + 4;
      const bottom = index + width * 4;
      const diff = Math.abs(copy[index] - copy[right]) + Math.abs(copy[index + 1] - copy[right + 1]) + Math.abs(copy[index + 2] - copy[right + 2]) + Math.abs(copy[index] - copy[bottom]) + Math.abs(copy[index + 1] - copy[bottom + 1]) + Math.abs(copy[index + 2] - copy[bottom + 2]);
      if (diff > threshold * 3) {
        data[index] = blendChannel(data[index], 20, amount * 0.85);
        data[index + 1] = blendChannel(data[index + 1], 24, amount * 0.85);
        data[index + 2] = blendChannel(data[index + 2], 32, amount * 0.85);
      }
    }
  }
}

function blockifyFrame(data, amount) {
  for (let index = 0; index < data.length; index += 4) {
    data[index] = blendChannel(data[index], Math.round(data[index] / 42) * 42, amount);
    data[index + 1] = blendChannel(data[index + 1], Math.round(data[index + 1] / 42) * 42, amount);
    data[index + 2] = blendChannel(data[index + 2], Math.round(data[index + 2] / 42) * 42, amount);
  }
}

function drawCartoonFaceGuides(ctx, size, amount, style) {
  ctx.save();
  ctx.globalAlpha = 0.18 + amount * 0.34;
  ctx.strokeStyle = style === "beauty" ? "#1f2937" : "#082f49";
  ctx.lineWidth = Math.max(2, size * 0.012);
  ctx.beginPath();
  ctx.ellipse(size * 0.5, size * 0.47, size * 0.28, size * 0.34, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 0.16 + amount * 0.28;
  ctx.fillStyle = style === "beauty" ? "#ffffff" : "#dff8ff";
  ctx.beginPath();
  ctx.ellipse(size * 0.39, size * 0.42, size * 0.045, size * 0.03, 0, 0, Math.PI * 2);
  ctx.ellipse(size * 0.61, size * 0.42, size * 0.045, size * 0.03, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBlockAvatarOverlay(ctx, size, blockCount, amount) {
  const block = size / blockCount;
  ctx.save();
  ctx.globalAlpha = 0.28 + amount * 0.42;
  ctx.strokeStyle = "rgba(2, 6, 23, 0.72)";
  ctx.lineWidth = Math.max(1, block * 0.08);
  for (let i = 0; i <= blockCount; i += 1) {
    const pos = Math.round(i * block) + 0.5;
    ctx.beginPath();
    ctx.moveTo(pos, 0);
    ctx.lineTo(pos, size);
    ctx.moveTo(0, pos);
    ctx.lineTo(size, pos);
    ctx.stroke();
  }
  ctx.globalAlpha = 0.44 + amount * 0.36;
  ctx.lineWidth = Math.max(3, block * 0.24);
  ctx.strokeRect(block * 5, block * 4, size - block * 10, size - block * 8);
  ctx.restore();
}

function blendChannel(original, target, amount) {
  return Math.max(0, Math.min(255, Math.round(original * (1 - amount) + target * amount)));
}

function getVideoCoverSource(video) {
  const videoWidth = video.videoWidth || 720;
  const videoHeight = video.videoHeight || 720;
  const sourceSize = Math.min(videoWidth, videoHeight);
  return {
    x: Math.max(0, Math.round((videoWidth - sourceSize) / 2)),
    y: Math.max(0, Math.round((videoHeight - sourceSize) / 2)),
    width: sourceSize,
    height: sourceSize
  };
}

function stopCameraStream() {
  stopCameraEffectLoop();
  if (cameraStream) {
    cameraStream.getTracks().forEach((track) => track.stop());
    cameraStream = null;
  }

  if (cameraVideo) {
    cameraVideo.srcObject = null;
  }
}

function structuredCloneSafe(value) {
  return JSON.parse(JSON.stringify(value));
}
})();
