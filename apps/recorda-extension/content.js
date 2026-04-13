let root = null;
let annotationCanvas = null;
let annotationContext = null;
let promptRoot = null;
let promptScrollTimer = null;
let cameraRoot = null;
let cameraVideo = null;
let cameraBg = null;
let cameraAccessory = null;
let cameraStream = null;
let isDragging = false;
let dragOffset = { x: 0, y: 0 };
let cameraDragging = false;
let cameraDragOffset = { x: 0, y: 0 };
let annotationEnabled = false;
let drawing = false;
let annotationTool = "pen";
let draftShape = null;
let shapes = [];

chrome.runtime.onMessage.addListener((message) => {
  if (message?.type === "SET_RECORDING_OVERLAY") {
    ensureOverlay();
    if (message.visible) {
      root.classList.add("visible");
      updateOverlayState(message.state);
    } else {
      root.classList.remove("visible");
    }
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
});

function ensureOverlay() {
  if (root) {
    return;
  }

  root = document.createElement("div");
  root.id = "recorda-overlay-root";
  root.innerHTML = `
    <div class="recorda-overlay">
      <div class="recorda-overlay__drag">Recorda Overlay</div>
      <div class="recorda-overlay__body">
        <div class="recorda-overlay__pill" id="recorda-overlay-pill">idle</div>
        <p id="recorda-overlay-copy">录制开始后，这里会显示当前模式与后续标注入口。</p>
        <div class="recorda-overlay__actions">
          <button class="recorda-overlay__button" id="recorda-overlay-annotation">开启标注</button>
          <button class="recorda-overlay__button" data-tool="pen">画笔</button>
          <button class="recorda-overlay__button" data-tool="highlighter">荧光笔</button>
          <button class="recorda-overlay__button" data-tool="rectangle">矩形</button>
          <button class="recorda-overlay__button" data-tool="arrow">箭头</button>
          <button class="recorda-overlay__button" id="recorda-overlay-undo">撤销</button>
          <button class="recorda-overlay__button" id="recorda-overlay-clear">清空</button>
        </div>
      </div>
    </div>
  `;

  document.documentElement.appendChild(root);

  const dragHandle = root.querySelector(".recorda-overlay__drag");
  dragHandle.addEventListener("mousedown", startDragging);
  root.querySelector("#recorda-overlay-annotation").addEventListener("click", toggleAnnotation);
  root.querySelector("#recorda-overlay-clear").addEventListener("click", clearAnnotations);
  root.querySelector("#recorda-overlay-undo").addEventListener("click", undoAnnotation);
  root.querySelectorAll("[data-tool]").forEach((button) => {
    button.addEventListener("click", () => setTool(button.dataset.tool));
  });
  window.addEventListener("mousemove", onDragging);
  window.addEventListener("mouseup", stopDragging);
}

function updateOverlayState(state) {
  const pill = root.querySelector("#recorda-overlay-pill");
  const copy = root.querySelector("#recorda-overlay-copy");
  pill.textContent = state?.status ?? "idle";

  if (state?.status === "recording") {
    copy.textContent = state.mode === "desktop" ? "当前模式：桌面/窗口录制。" : "当前模式：标签页录制。";
  } else if (state?.status === "paused") {
    copy.textContent = "录制已暂停，标注与提词器仍可本地调整。";
  } else {
    copy.textContent = "录制开始后，这里会显示当前模式与后续标注入口。";
  }

  updateAnnotationButton();
  updateToolButtons();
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
    <div class="recorda-camera__bg" data-theme="soft-cream"></div>
    <video class="recorda-camera__video" autoplay muted playsinline></video>
    <div class="recorda-camera__accessory" data-accessory="none"></div>
  `;
  document.documentElement.appendChild(cameraRoot);

  cameraBg = cameraRoot.querySelector(".recorda-camera__bg");
  cameraVideo = cameraRoot.querySelector(".recorda-camera__video");
  cameraAccessory = cameraRoot.querySelector(".recorda-camera__accessory");

  cameraRoot.addEventListener("mousedown", startCameraDragging);
  window.addEventListener("mousemove", onCameraDragging);
  window.addEventListener("mouseup", stopCameraDragging);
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
  button.textContent = annotationEnabled ? "关闭标注" : "开启标注";
}

function updateToolButtons() {
  if (!root) {
    return;
  }

  root.querySelectorAll("[data-tool]").forEach((button) => {
    button.style.outline = button.dataset.tool === annotationTool ? "2px solid rgba(165, 83, 106, 0.35)" : "none";
  });
}

function setTool(tool) {
  annotationTool = tool ?? "pen";
  chrome.runtime.sendMessage({
    type: "SET_ANNOTATION_TOOL",
    tool: annotationTool
  });
  updateToolButtons();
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
      points: [{ x: event.clientX, y: event.clientY }]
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
  shapes = [];
  draftShape = null;
  redrawShapes();
}

function undoAnnotation() {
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

  if (shape.tool === "pen" || shape.tool === "highlighter") {
    const points = shape.points ?? [];
    if (points.length < 2) {
      return;
    }

    annotationContext.save();
    annotationContext.strokeStyle = shape.tool === "highlighter" ? "rgba(255, 235, 120, 0.65)" : "#ff6b6b";
    annotationContext.lineWidth = shape.tool === "highlighter" ? 12 : 4;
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
    stopCameraStream();
    return;
  }

  applyCameraLayout(payload);
  cameraBg.dataset.theme = payload?.animeBackground ?? "soft-cream";
  cameraAccessory.dataset.accessory = payload?.accessory ?? "none";
  cameraVideo.style.transform = payload?.mirrored === false ? "scaleX(1)" : "scaleX(-1)";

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
  }
}

function applyCameraLayout(payload) {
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
}

function startCameraDragging(event) {
  if (!cameraRoot) {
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
}

function stopCameraDragging() {
  cameraDragging = false;
}

function stopCameraStream() {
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
