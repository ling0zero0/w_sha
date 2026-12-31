import type { AiModelProfileView, AiProviderId, AiProviderProtocol, AiProviderView, CreateAiProviderRequest } from "@werewolf/shared";
import { FlaskConical, Plus, Save, Server, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import type { AiAdminClient } from "./ai-client";
import { CredentialInput } from "./CredentialInput";
import { FormStatus } from "./FormStatus";
import { useAiForm } from "./useAiForm";

interface ProviderPanelProps {
  providers: AiProviderView[];
  models: AiModelProfileView[];
  client: AiAdminClient;
  onChanged(): Promise<void>;
}

const emptyProvider: CreateAiProviderRequest = {
  name: "",
  protocol: "openai-compatible-chat",
  baseUrl: "",
  enabled: true
};

export function ProviderPanel({ providers, models, client, onChanged }: ProviderPanelProps) {
  const [selectedId, setSelectedId] = useState<AiProviderId | "new">(providers[0]?.id ?? "new");
  const selected = providers.find((provider) => provider.id === selectedId);

  return (
    <div className="ai-resource-layout">
      <aside className="ai-resource-list" aria-label="服务连接列表">
        <div className="ai-list-heading">
          <div>
            <span>{providers.length}</span>
            <strong>服务连接</strong>
          </div>
          <button type="button" className="ai-icon-button" aria-label="新建服务连接" title="新建服务连接" onClick={() => setSelectedId("new")}>
            <Plus size={18} aria-hidden="true" />
          </button>
        </div>
        {providers.map((provider) => (
          <button
            type="button"
            className={`ai-list-item${selectedId === provider.id ? " is-selected" : ""}`}
            key={provider.id}
            onClick={() => setSelectedId(provider.id)}
          >
            <Server size={18} aria-hidden="true" />
            <span>
              <strong>{provider.name}</strong>
              <small>{provider.baseUrl}</small>
            </span>
            <i className={provider.enabled ? "is-enabled" : ""} role="img" aria-label={provider.enabled ? "已启用" : "已停用"} />
          </button>
        ))}
        {providers.length === 0 ? <p className="ai-list-empty">尚未配置服务连接</p> : null}
      </aside>
      <ProviderForm
        key={selected?.id ?? "new"}
        {...(selected ? { provider: selected } : {})}
        models={models}
        client={client}
        onChanged={onChanged}
        onDeleted={() => setSelectedId("new")}
      />
    </div>
  );
}

function ProviderForm({
  provider,
  models,
  client,
  onChanged,
  onDeleted
}: {
  provider?: AiProviderView;
  models: AiModelProfileView[];
  client: AiAdminClient;
  onChanged(): Promise<void>;
  onDeleted(): void;
}) {
  const form = useAiForm({
    name: provider?.name ?? emptyProvider.name,
    protocol: provider?.protocol ?? emptyProvider.protocol,
    baseUrl: provider?.baseUrl ?? emptyProvider.baseUrl,
    enabled: provider?.enabled ?? emptyProvider.enabled,
    apiKey: "",
    clearCredential: false
  });
  const { values, saving, testing, status } = form;
  const modelForTest = provider ? models.find((model) => model.providerId === provider.id) : undefined;
  const providerConfigurationChanged =
    provider !== undefined &&
    (values.name !== provider.name ||
      values.protocol !== provider.protocol ||
      values.baseUrl !== provider.baseUrl ||
      values.enabled !== provider.enabled ||
      values.apiKey.length > 0 ||
      values.clearCredential);

  async function save(event: FormEvent) {
    event.preventDefault();
    const submittedKey = values.apiKey || undefined;
    form.update({ apiKey: "" });
    await form.submit(
      async () => {
        if (provider) {
          await client.updateProvider(provider.id, {
            name: values.name,
            protocol: values.protocol,
            baseUrl: values.baseUrl,
            enabled: values.enabled,
            ...(submittedKey ? { apiKey: submittedKey } : {}),
            ...(!submittedKey && values.clearCredential ? { clearCredential: true as const } : {})
          });
        } else {
          await client.createProvider({
            name: values.name,
            protocol: values.protocol,
            baseUrl: values.baseUrl,
            enabled: values.enabled,
            ...(submittedKey ? { apiKey: submittedKey } : {})
          });
        }
        form.update({ clearCredential: false });
        await onChanged();
      },
      "服务连接已保存",
      "保存服务连接失败"
    );
  }

  async function testConnection() {
    if (!provider) return;
    await form.runTest(() => client.testProvider(provider.id), "连接测试通过", "连接测试失败");
  }

  async function remove() {
    if (!provider || !window.confirm(`删除服务连接“${provider.name}”？`)) return;
    await form.destroy(async () => {
      await client.deleteProvider(provider.id);
      onDeleted();
      await onChanged();
    }, "删除服务连接失败");
  }

  return (
    <form className="ai-editor" onSubmit={save}>
      <header className="ai-editor-heading">
        <div>
          <p className="eyebrow">{provider ? "编辑连接" : "新建连接"}</p>
          <h2>{provider?.name ?? "添加模型服务"}</h2>
        </div>
        {provider ? (
          <button
            type="button"
            className="ai-icon-button ai-delete-button"
            aria-label="删除服务连接"
            title="删除服务连接"
            disabled={saving || testing}
            onClick={() => void remove()}
          >
            <Trash2 size={18} aria-hidden="true" />
          </button>
        ) : null}
      </header>

      <div className="ai-form-grid">
        <label>
          <span>名称</span>
          <input required maxLength={80} value={values.name} disabled={saving} onChange={(event) => form.setField("name", event.target.value)} />
        </label>
        <label>
          <span>接口格式</span>
          <select value={values.protocol} disabled={saving} onChange={(event) => form.setField("protocol", event.target.value as AiProviderProtocol)}>
            <option value="openai-compatible-chat">OpenAI Chat Completions</option>
            <option value="openai-responses">OpenAI Responses</option>
          </select>
        </label>
        <label className="ai-full-field">
          <span>服务地址</span>
          <input
            required
            type="url"
            placeholder="http://127.0.0.1:11434/v1"
            value={values.baseUrl}
            disabled={saving}
            onChange={(event) => form.setField("baseUrl", event.target.value)}
          />
        </label>
        <CredentialInput
          value={values.apiKey}
          configured={provider?.credentialConfigured ?? false}
          hint={provider?.credentialHint ?? null}
          disabled={saving}
          clearRequested={values.clearCredential}
          onChange={(value) => form.setField("apiKey", value)}
          onClearRequested={(value) => form.setField("clearCredential", value)}
        />
      </div>
      <p className="ai-inline-notice">
        请求由运行游戏服务的电脑发出。127.0.0.1 指向那台电脑本身；服务在另一台设备时，请填写它的局域网地址。服务地址填到 /v1，系统会追加{" "}
        {values.protocol === "openai-responses" ? "/responses" : "/chat/completions"}。
      </p>

      <label className="ai-toggle-row">
        <input type="checkbox" checked={values.enabled} disabled={saving} onChange={(event) => form.setField("enabled", event.target.checked)} />
        <span>启用此服务连接</span>
      </label>

      <FormStatus status={status} />
      <footer className="ai-form-actions">
        {provider ? (
          <button
            type="button"
            className="ai-secondary-button"
            disabled={saving || testing || providerConfigurationChanged || !modelForTest}
            onClick={() => void testConnection()}
          >
            <FlaskConical size={17} aria-hidden="true" />
            {testing ? "正在测试…" : "测试服务连接"}
          </button>
        ) : null}
        <button type="submit" className="ai-primary-button" disabled={saving || testing}>
          <Save size={17} aria-hidden="true" />
          {saving ? "正在保存…" : "保存连接"}
        </button>
      </footer>
      {provider ? (
        <small className="ai-form-help">
          {providerConfigurationChanged
            ? "服务连接内容已修改。请先保存，再测试更新后的接口地址和密钥。"
            : modelForTest
              ? `测试会使用此服务下名称靠前的已保存模型“${modelForTest.name}”。要测试指定模型，请到“模型”页点击对应模型的“测试模型”。`
              : "此服务还没有模型配置。请先保存一个模型，再返回这里测试连接。"}
        </small>
      ) : null}
    </form>
  );
}
