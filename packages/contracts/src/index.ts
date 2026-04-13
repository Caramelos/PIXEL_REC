export type CaptureKind = "screen" | "window" | "region" | "camera" | "audio-only";
export type Resolution = "720p" | "1080p" | "2k" | "4k";
export type VideoFormat = "mp4" | "webm";
export type BitrateMode = "low" | "medium" | "high" | "custom";
export type AvatarMode = "anime" | "stylized" | "preset-avatar";
export type AvatarStyle = "jp-anime" | "guoman" | "q-cartoon" | "pixar-lite" | "line-art" | "cyber";
export type AvatarPosition = "left" | "right" | "bottom" | "fullscreen";
export type VoicePreset =
  | "original"
  | "loli"
  | "boy"
  | "mature-female"
  | "warm-male"
  | "robot"
  | "radio"
  | "cute-cartoon";

export type CaptureDraft = {
  kind: CaptureKind;
  targetId: string;
};

export type MediaDraft = {
  resolution: Resolution;
  fps: 24 | 30 | 60;
  bitrateMode: BitrateMode;
  format: VideoFormat;
  includeSystemAudio: boolean;
  includeMicrophone: boolean;
  includeCamera: boolean;
};

export type AvatarDraft = {
  enabled: boolean;
  mode: AvatarMode;
  style: AvatarStyle;
  position: AvatarPosition;
  scale: number;
  opacity: number;
  showRealCamera: boolean;
};

export type VoiceDraft = {
  enabled: boolean;
  preset: VoicePreset;
  strength: number;
  exportDualTrack: boolean;
};

export type RecordingDraft = {
  source: CaptureDraft;
  media: MediaDraft;
  avatar: AvatarDraft;
  voice: VoiceDraft;
};
