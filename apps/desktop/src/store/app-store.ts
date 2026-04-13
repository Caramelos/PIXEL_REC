import { create } from "zustand";
import type { RecordingDraft } from "@recorda/contracts";

type NavKey = "record" | "library" | "avatar";

type AppState = {
  activeNav: NavKey;
  recordingDraft: RecordingDraft;
  setActiveNav: (nav: NavKey) => void;
};

const defaultDraft: RecordingDraft = {
  source: {
    kind: "screen",
    targetId: "primary-display"
  },
  media: {
    resolution: "1080p",
    fps: 30,
    bitrateMode: "medium",
    format: "mp4",
    includeSystemAudio: true,
    includeMicrophone: true,
    includeCamera: true
  },
  avatar: {
    enabled: true,
    mode: "stylized",
    style: "pixar-lite",
    position: "right",
    scale: 0.82,
    opacity: 1,
    showRealCamera: false
  },
  voice: {
    enabled: true,
    preset: "warm-male",
    strength: 42,
    exportDualTrack: true
  }
};

export const useAppStore = create<AppState>((set) => ({
  activeNav: "record",
  recordingDraft: defaultDraft,
  setActiveNav: (nav) => set({ activeNav: nav })
}));
