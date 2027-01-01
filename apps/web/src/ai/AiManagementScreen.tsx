import "../styles/ai.css";
import { Bot, Cpu, LoaderCircle, RefreshCw, Server, ShieldCheck } from "lucide-react";
import { useRef, useState } from "react";
import { BotProfilePanel } from "./BotProfilePanel";
import { ModelPanel } from "./ModelPanel";
import { ProviderPanel } from "./ProviderPanel";
import { useAiConfiguration } from "./useAiConfiguration";

type AiTab = "providers" | "models" | "profiles";

const tabs = [
  { id: "providers" as const, label: "服务连接", icon: Server },
  { id: "models" as const, label: "模型", icon: Cpu },
  { id: "profiles" as const, label: "机器人档案", icon: Bot }
];

export function AiManagementScreen() {
  const [tab, setTab] = useState<AiTab>("providers");
  const tabRefs = useRef<Partial<Record<AiTab, HTMLButtonElement | null>>>({});
  const { client, configuration, loadState, loadError, reload } = useAiConfiguration();

  return (
    <main className="ai-shell">
      <header className="ai-topbar">
        <a className="brand" href="/" aria-label="返回主持人大厅">
          <ShieldCheck size={23} aria-hidden="true" />
          <span>狼人杀</span>
        </a>
        <nav className="ai-host-nav" aria-label="主机管理">
          <a href="/">主持人大厅</a>
          <a href="/ai" aria-current="page">
            AI 玩家
          </a>
        </nav>
      </header>

      <section className="ai-workspace">
        <header className="ai-page-heading">
          <div>
            <p className="eyebrow">本地主机管理</p>
            <h1>AI 玩家配置</h1>
            <p>完成服务连接、模型测试和机器人档案后，即可在大厅添加 AI 玩家。</p>
          </div>
          <button type="button" className="ai-refresh-button" disabled={loadState === "loading"} onClick={() => void reload()}>
            <RefreshCw className={loadState === "loading" ? "ai-spin" : ""} size={17} aria-hidden="true" />
            刷新
          </button>
        </header>

        <ol className="ai-setup-guide" aria-label="AI 玩家配置步骤">
          <li><strong>1. 服务连接</strong><span>填写模型服务地址和 API 密钥并保存。</span></li>
          <li><strong>2. 模型</strong><span>填写服务商提供的模型 ID，保存后测试。</span></li>
          <li><strong>3. 机器人档案</strong><span>选择已启用的模型，保存后回大厅添加。</span></li>
        </ol>

        <div className="ai-tab-list" role="tablist" aria-label="AI 配置类别">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              id={`ai-tab-${id}`}
              ref={(element) => { tabRefs.current[id] = element; }}
              type="button"
              role="tab"
              aria-selected={tab === id}
              aria-controls="ai-tab-panel"
              tabIndex={tab === id ? 0 : -1}
              className={tab === id ? "is-selected" : ""}
              onClick={() => setTab(id)}
              onKeyDown={(event) => {
                const index = tabs.findIndex((item) => item.id === id);
                const next = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1
                  : event.key === "ArrowRight" ? (index + 1) % tabs.length
                    : event.key === "ArrowLeft" ? (index + tabs.length - 1) % tabs.length : null;
                if (next === null) return;
                event.preventDefault();
                const nextId = tabs[next]!.id;
                setTab(nextId);
                tabRefs.current[nextId]?.focus();
              }}
            >
              <Icon size={18} aria-hidden="true" />
              {label}
              <span>
                {id === "providers" ? configuration.providers.length : id === "models" ? configuration.models.length : configuration.botProfiles.length}
              </span>
            </button>
          ))}
        </div>

        <section id="ai-tab-panel" className="ai-tab-panel" role="tabpanel" aria-labelledby={`ai-tab-${tab}`}>
        {loadState === "loading" ? (
          <div className="ai-load-state" role="status">
            <LoaderCircle className="ai-spin" size={24} aria-hidden="true" />
            正在加载 AI 配置
          </div>
        ) : loadState === "error" ? (
          <div className="ai-load-state is-error" role="alert">
            <strong>无法打开 AI 管理页面</strong>
            <span>{loadError}</span>
            <button type="button" onClick={() => void reload()}>
              重试
            </button>
          </div>
        ) : (
          <>
            {tab === "providers" ? (
              <ProviderPanel providers={configuration.providers} models={configuration.models} client={client} onChanged={reload} />
            ) : tab === "models" ? (
              <ModelPanel models={configuration.models} providers={configuration.providers} client={client} onChanged={reload} />
            ) : (
              <BotProfilePanel profiles={configuration.botProfiles} models={configuration.models} client={client} onChanged={reload} />
            )}
          </>
        )}
        </section>
      </section>
    </main>
  );
}
