import { useAppStore } from "./store/app-store";
import { APP_NAME } from "@recorda/shared";

const navItems = [
  { id: "record", label: "新建录制", description: "选择录制源、声音、形象与提词器后开始录制。" },
  { id: "library", label: "历史视频", description: "查看本地录制历史、导出记录与待上传内容。" },
  { id: "avatar", label: "形象设置", description: "管理动漫化、轻度拟人和预设虚拟形象。" }
] as const;

const setupCards = [
  "录制来源",
  "声音设置",
  "形象风格",
  "变声",
  "背景",
  "提词器"
];

export function App() {
  const { activeNav, setActiveNav, recordingDraft } = useAppStore();

  return (
    <main className="app-shell">
      <section className="hero-panel">
        <div>
          <p className="eyebrow">{APP_NAME} Workspace</p>
          <h1>录屏、拟人形象与风格化声音在一个工作台里完成</h1>
          <p className="hero-copy">
            先把 P0 主链路搭稳：录制、标注、形象驱动、变声、导出。后续再逐步接入 Loom 风格分享闭环。
          </p>
        </div>
        <div className="status-card">
          <span className="status-chip">P0 Planning Ready</span>
          <dl>
            <div>
              <dt>默认分辨率</dt>
              <dd>{recordingDraft.media.resolution}</dd>
            </div>
            <div>
              <dt>帧率</dt>
              <dd>{recordingDraft.media.fps} fps</dd>
            </div>
            <div>
              <dt>形象模式</dt>
              <dd>{recordingDraft.avatar.mode}</dd>
            </div>
            <div>
              <dt>变声</dt>
              <dd>{recordingDraft.voice.preset}</dd>
            </div>
          </dl>
        </div>
      </section>

      <section className="nav-grid">
        {navItems.map((item) => (
          <button
            key={item.id}
            className={item.id === activeNav ? "nav-card active" : "nav-card"}
            aria-pressed={item.id === activeNav}
            onClick={() => setActiveNav(item.id)}
            type="button"
          >
            <strong>{item.label}</strong>
            <span>{item.description}</span>
          </button>
        ))}
      </section>

      <section className="workspace-grid">
        <article className="workspace-panel">
          <div className="panel-header">
            <p className="eyebrow">录制前设置</p>
            <h2>围绕 P0 功能组织控制面板</h2>
          </div>
          <div className="setup-grid">
            {setupCards.map((card) => (
              <div key={card} className="setup-card">
                <span>{card}</span>
                <small>待接入真实配置与设备数据</small>
              </div>
            ))}
          </div>
        </article>

        <article className="workspace-panel">
          <div className="panel-header">
            <p className="eyebrow">当前视图</p>
            <h2>{navItems.find((item) => item.id === activeNav)?.label}</h2>
          </div>
          <div className="placeholder-stack">
            <div className="placeholder-box">
              <span>录制引擎</span>
            </div>
            <div className="placeholder-box tint">
              <span>悬浮条 / 标注 / 鼠标特效</span>
            </div>
            <div className="placeholder-box accent">
              <span>虚拟形象 / 变声 / 导出</span>
            </div>
          </div>
        </article>
      </section>
    </main>
  );
}
