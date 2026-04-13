let activeRecorder = null;
let activeStream = null;
let mixedStream = null;
let micStream = null;
let activeAudioContext = null;
let recordedChunks = [];

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  void handleMessage(message)
    .then(() => sendResponse({ ok: true }))
    .catch((error) =>
      sendResponse({
        ok: false,
        error: error instanceof Error ? error.message : "Unknown error"
      })
    );

  return true;
});

async function handleMessage(message) {
  if (message?.target !== "offscreen") {
    return;
  }

  switch (message.type) {
    case "START_RECORDING":
      await startRecording(message.payload);
      break;
    case "PAUSE_RECORDING":
      await pauseRecording();
      break;
    case "RESUME_RECORDING":
      await resumeRecording();
      break;
    case "STOP_RECORDING":
      await stopRecording();
      break;
    default:
      break;
  }
}

async function startRecording({ source, streamId, includeAudio, includeMic }) {
  if (activeRecorder?.state === "recording") {
    throw new Error("Recorder is already running.");
  }

  await chrome.runtime.sendMessage({
    type: "LOG_EVENT",
    message: `offscreen 开始准备 ${source} 录制流。`
  });

  const constraints =
    source === "tab"
      ? {
          audio: includeAudio
            ? {
                mandatory: {
                  chromeMediaSource: "tab",
                  chromeMediaSourceId: streamId
                }
              }
            : false,
          video: {
            mandatory: {
              chromeMediaSource: "tab",
              chromeMediaSourceId: streamId
            }
          }
        }
      : {
          audio: includeAudio
            ? {
                mandatory: {
                  chromeMediaSource: "desktop",
                  chromeMediaSourceId: streamId
                }
              }
            : false,
          video: {
            mandatory: {
              chromeMediaSource: "desktop",
              chromeMediaSourceId: streamId
            }
          }
        };

  try {
    activeStream = await navigator.mediaDevices.getUserMedia(constraints);
  } catch (error) {
    await chrome.runtime.sendMessage({
      type: "OFFSCREEN_RECORDING_FAILED",
      error: error instanceof Error ? error.message : "Unable to capture media stream."
    });
    throw error;
  }

  mixedStream = await buildMixedStream(activeStream, Boolean(includeMic));
  recordedChunks = [];
  activeRecorder = new MediaRecorder(mixedStream, getRecorderOptions());

  activeRecorder.ondataavailable = (event) => {
    if (event.data.size > 0) {
      recordedChunks.push(event.data);
    }
  };

  activeRecorder.onstop = async () => {
    const blob = new Blob(recordedChunks, { type: "video/webm" });
    try {
      await chrome.runtime.sendMessage({
        type: "LOG_EVENT",
        message: "offscreen 正在整理录制数据。"
      });
      const filename = `recorda-${new Date().toISOString().replace(/[:.]/g, "-")}.webm`;
      const dataUrl = await blobToDataUrl(blob);
      await chrome.runtime.sendMessage({
        type: "OFFSCREEN_RECORDING_CHUNK_READY",
        payload: {
          dataUrl,
          filename
        }
      });
    } finally {
      resetRecorder();
      await chrome.runtime.sendMessage({ type: "OFFSCREEN_RECORDING_STOPPED" });
    }
  };

  activeRecorder.onerror = async (event) => {
    await chrome.runtime.sendMessage({
      type: "OFFSCREEN_RECORDING_FAILED",
      error: event.error?.message ?? "MediaRecorder failed."
    });
    resetRecorder();
  };

  activeRecorder.start(1000);
  await chrome.runtime.sendMessage({ type: "OFFSCREEN_RECORDING_STARTED" });
}

async function stopRecording() {
  if (!activeRecorder) {
    return;
  }

  await chrome.runtime.sendMessage({
    type: "LOG_EVENT",
    message: "offscreen 收到停止录制请求。"
  });

  if (activeRecorder.state !== "inactive") {
    activeRecorder.stop();
  }
}

async function pauseRecording() {
  if (!activeRecorder || activeRecorder.state !== "recording") {
    return;
  }

  await chrome.runtime.sendMessage({
    type: "LOG_EVENT",
    message: "offscreen 正在暂停录制。"
  });
  activeRecorder.pause();
  await chrome.runtime.sendMessage({ type: "OFFSCREEN_RECORDING_PAUSED" });
}

async function resumeRecording() {
  if (!activeRecorder || activeRecorder.state !== "paused") {
    return;
  }

  await chrome.runtime.sendMessage({
    type: "LOG_EVENT",
    message: "offscreen 正在继续录制。"
  });
  activeRecorder.resume();
  await chrome.runtime.sendMessage({ type: "OFFSCREEN_RECORDING_RESUMED" });
}

async function buildMixedStream(baseStream, includeMic) {
  const videoTracks = baseStream.getVideoTracks();
  activeAudioContext = new AudioContext();
  const destination = activeAudioContext.createMediaStreamDestination();

  const sourceTracks = [...baseStream.getAudioTracks()];

  if (includeMic) {
    try {
      micStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true
        },
        video: false
      });
      sourceTracks.push(...micStream.getAudioTracks());
    } catch {
      micStream = null;
      // Keep recording even if mic permission is denied.
    }
  }

  if (sourceTracks.length > 0) {
    const audioStreams = sourceTracks.map((track) => new MediaStream([track]));
    audioStreams.forEach((stream) => {
      const sourceNode = activeAudioContext.createMediaStreamSource(stream);
      sourceNode.connect(destination);
    });
  }

  return new MediaStream([
    ...videoTracks,
    ...destination.stream.getAudioTracks()
  ]);
}

function getRecorderOptions() {
  const candidates = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm"
  ];

  const mimeType = candidates.find((item) => MediaRecorder.isTypeSupported(item));
  return mimeType ? { mimeType } : undefined;
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
        return;
      }

      reject(new Error("Unable to encode blob."));
    };
    reader.onerror = () => reject(reader.error ?? new Error("FileReader failed."));
    reader.readAsDataURL(blob);
  });
}

function resetRecorder() {
  activeRecorder = null;
  recordedChunks = [];

  if (activeStream) {
    activeStream.getTracks().forEach((track) => track.stop());
    activeStream = null;
  }

  if (mixedStream) {
    mixedStream.getTracks().forEach((track) => track.stop());
    mixedStream = null;
  }

  if (micStream) {
    micStream.getTracks().forEach((track) => track.stop());
    micStream = null;
  }

  if (activeAudioContext) {
    void activeAudioContext.close().catch(() => {});
    activeAudioContext = null;
  }
}
