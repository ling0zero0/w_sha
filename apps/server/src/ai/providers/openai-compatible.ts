import { isBlockedAiProviderHostname, type AiModelProfile } from "@werewolf/shared";
import {
  parseAiModelDecision,
  type AiConnectionTestResult,
  type AiDecisionRequest,
  type AiDecisionResponse,
  type AiModelDecision,
  type AiProviderError,
  type AiTokenUsage,
  type ModelProvider
} from "../model-provider.js";
import type { ModelProviderConnection } from "../provider-registry.js";

type FetchImplementation = typeof fetch;
type OpenAiApiMode = "chat-completions" | "responses";

export interface OpenAiCompatibleProviderOptions extends ModelProviderConnection {
  apiMode?: OpenAiApiMode;
  fetch?: FetchImplementation;
  now?: () => number;
}

interface RequestSuccess {
  ok: true;
  content: string;
  usage: AiTokenUsage;
}

interface RequestFailure {
  ok: false;
  error: AiProviderError;
}

type RequestResult = RequestSuccess | RequestFailure;
type AbortSource = "none" | "caller" | "timeout";
const maxProviderResponseBytes = 1_048_576;

const safeMessages = {
  AUTHENTICATION_FAILED: "模型服务拒绝了 API 密钥，请检查密钥和账号权限。",
  MODEL_NOT_FOUND: "服务商未找到该模型，请核对模型 ID。",
  RATE_LIMITED: "已达到模型服务的调用频率限制，请稍后重试。",
  PROVIDER_ERROR: "模型服务暂时不可用，请稍后重试。",
  REQUEST_REJECTED: "模型服务拒绝了请求，请检查模型接口兼容性和参数。",
  NETWORK_ERROR: "无法连接模型服务，请检查服务地址和网络。",
  DNS_ERROR: "无法解析服务地址，请检查域名和网络连接。",
  CONNECTION_REFUSED: "模型服务拒绝连接，请确认服务已启动并监听该地址。",
  TIMEOUT: "模型请求超时，请检查服务响应和超时设置。",
  CANCELLED: "模型请求已取消。",
  INVALID_RESPONSE: "模型服务返回的数据格式无法识别。"
} as const;

export class OpenAiCompatibleProvider implements ModelProvider {
  private readonly endpoint: string;
  private readonly apiKey: string | null;
  private readonly apiMode: OpenAiApiMode;
  private readonly fetchImplementation: FetchImplementation;
  private readonly now: () => number;

  constructor(options: OpenAiCompatibleProviderOptions) {
    this.apiMode = options.apiMode ?? "chat-completions";
    this.endpoint = createOpenAiEndpoint(options.baseUrl, this.apiMode);
    this.apiKey = normalizeApiKey(options.apiKey);
    this.fetchImplementation = options.fetch ?? fetch;
    this.now = options.now ?? Date.now;
  }

  async decide(request: AiDecisionRequest, signal: AbortSignal): Promise<AiDecisionResponse> {
    const startedAt = this.now();
    const result = await this.request(createDecisionBody(this.apiMode, request), request.model.requestTimeoutMs, signal);
    const metadata = this.metadata(startedAt);

    if (!result.ok) {
      return { ok: false, ...metadata, error: result.error };
    }

    let decision: AiModelDecision | null = null;
    try {
      decision = parseAiModelDecision(JSON.parse(result.content));
    } catch {
      return {
        ok: false,
        ...metadata,
        error: createError("INVALID_RESPONSE")
      };
    }

    return {
      ok: true,
      ...metadata,
      decision,
      usage: result.usage
    };
  }

  async testConnection(model: AiModelProfile, signal: AbortSignal): Promise<AiConnectionTestResult> {
    const startedAt = this.now();
    const result = await this.request(createTestBody(this.apiMode, model.model), model.requestTimeoutMs, signal);
    const metadata = this.metadata(startedAt);

    if (!result.ok) {
      return { ok: false, ...metadata, error: result.error };
    }
    return { ok: true, ...metadata };
  }

  private async request(body: Record<string, unknown>, timeoutMs: number, callerSignal: AbortSignal): Promise<RequestResult> {
    const abort = composeAbortSignal(callerSignal, timeoutMs);

    try {
      if (callerSignal.aborted) {
        return { ok: false, error: createError("CANCELLED") };
      }

      const response = await this.fetchImplementation(this.endpoint, {
        method: "POST",
        redirect: "manual",
        headers: this.headers(),
        body: JSON.stringify(body),
        signal: abort.signal
      });

      if (!response.ok) {
        return {
          ok: false,
          error: classifyHttpError(response.status)
        };
      }

      const payload = await readResponsePayload(response, this.apiMode);
      if (!payload) {
        return { ok: false, error: createError("INVALID_RESPONSE") };
      }
      return {
        ok: true,
        content: payload.content,
        usage: payload.usage
      };
    } catch (error) {
      if (abort.source() === "timeout") {
        return { ok: false, error: createError("TIMEOUT", true) };
      }
      if (abort.source() === "caller" || callerSignal.aborted) {
        return { ok: false, error: createError("CANCELLED") };
      }
      return { ok: false, error: classifyNetworkError(error) };
    } finally {
      abort.dispose();
    }
  }

  private headers(): Headers {
    const headers = new Headers({
      "Content-Type": "application/json",
      Accept: "application/json"
    });
    if (this.apiKey !== null) {
      headers.set("Authorization", `Bearer ${this.apiKey}`);
    }
    return headers;
  }

  private metadata(startedAt: number): {
    latencyMs: number;
    completedAt: string;
  } {
    const completedAt = this.now();
    return {
      latencyMs: Math.max(0, completedAt - startedAt),
      completedAt: new Date(completedAt).toISOString()
    };
  }
}

function classifyNetworkError(error: unknown): AiProviderError {
  const code = readSystemErrorCode(error);
  if (code === "ENOTFOUND" || code === "EAI_AGAIN") {
    return createError("DNS_ERROR", true);
  }
  if (code === "ECONNREFUSED") {
    return createError("CONNECTION_REFUSED", true);
  }
  if (code === "ETIMEDOUT") {
    return createError("TIMEOUT", true);
  }
  return createError("NETWORK_ERROR", true);
}

function readSystemErrorCode(error: unknown): string | null {
  if (!isRecord(error) || !isRecord(error.cause)) return null;
  return typeof error.cause.code === "string" ? error.cause.code : null;
}

export function createOpenAiCompatibleProvider(connection: OpenAiCompatibleProviderOptions): OpenAiCompatibleProvider {
  return new OpenAiCompatibleProvider(connection);
}

export function createOpenAiResponsesProvider(connection: OpenAiCompatibleProviderOptions): OpenAiCompatibleProvider {
  return new OpenAiCompatibleProvider({ ...connection, apiMode: "responses" });
}

function createDecisionBody(apiMode: OpenAiApiMode, request: AiDecisionRequest): Record<string, unknown> {
  const messages = request.messages.map((message) => ({ role: message.role, content: message.content }));
  const generationOptions = request.model.temperature === null ? {} : { temperature: request.model.temperature };

  if (apiMode === "responses") {
    return {
      model: request.model.model,
      input: messages,
      max_output_tokens: request.model.maxOutputTokens,
      text: { format: { type: "json_object" } },
      ...generationOptions
    };
  }

  return {
    model: request.model.model,
    messages,
    max_tokens: request.model.maxOutputTokens,
    response_format: { type: "json_object" },
    ...generationOptions
  };
}

function createTestBody(apiMode: OpenAiApiMode, model: string): Record<string, unknown> {
  if (apiMode === "responses") {
    return {
      model,
      input: [{ role: "user", content: "Reply with OK." }],
      max_output_tokens: 32
    };
  }

  return {
    model,
    messages: [{ role: "user", content: "Reply with OK." }],
    max_tokens: 4,
    temperature: 0
  };
}

function createOpenAiEndpoint(baseUrl: string, apiMode: OpenAiApiMode): string {
  const url = new URL(baseUrl);
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("model provider base URL must use HTTP or HTTPS");
  }
  if (url.username || url.password) {
    throw new Error("model provider base URL must not contain credentials");
  }
  if (isBlockedAiProviderHostname(url.hostname)) {
    throw new Error("model provider base URL points to a blocked metadata or link-local address");
  }
  const route = apiMode === "responses" ? "responses" : "chat/completions";
  url.pathname = `${url.pathname.replace(/\/+$/, "")}/${route}`;
  url.search = "";
  url.hash = "";
  return url.toString();
}

function normalizeApiKey(apiKey: string | null): string | null {
  if (apiKey === null) return null;
  const normalized = apiKey.trim();
  return normalized ? normalized : null;
}

function classifyHttpError(status: number): AiProviderError {
  if (status === 401 || status === 403) {
    return createError("AUTHENTICATION_FAILED", false, status);
  }
  if (status === 404) {
    return createError("MODEL_NOT_FOUND", false, status);
  }
  if (status === 429) {
    return createError("RATE_LIMITED", true, status);
  }
  if (status >= 500 && status <= 599) {
    return createError("PROVIDER_ERROR", true, status);
  }
  return createError("REQUEST_REJECTED", false, status);
}

function createError(code: AiProviderError["code"], retryable = false, httpStatus: number | null = null): AiProviderError {
  return {
    code,
    message: safeMessages[code],
    retryable,
    httpStatus
  };
}

async function readResponsePayload(
  response: Response,
  apiMode: OpenAiApiMode
): Promise<{
  content: string;
  usage: AiTokenUsage;
} | null> {
  let value: unknown;
  try {
    const declaredLength = Number(response.headers.get("content-length"));
    if (Number.isFinite(declaredLength) && declaredLength > maxProviderResponseBytes) {
      await response.body?.cancel();
      return null;
    }
    if (!response.body) return null;

    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;
    try {
      for (;;) {
        const { done, value: chunk } = await reader.read();
        if (done) break;
        totalBytes += chunk.byteLength;
        if (totalBytes > maxProviderResponseBytes) {
          await reader.cancel();
          return null;
        }
        chunks.push(chunk);
      }
    } finally {
      reader.releaseLock();
    }

    const bytes = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    value = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
  if (!isRecord(value)) return null;
  if (apiMode === "responses") return readResponsesPayload(value);
  if (!Array.isArray(value.choices)) return null;
  const firstChoice = value.choices[0];
  if (!isRecord(firstChoice) || !isRecord(firstChoice.message)) return null;
  if (typeof firstChoice.message.content !== "string") return null;

  return {
    content: firstChoice.message.content,
    usage: normalizeChatUsage(value.usage)
  };
}

function readResponsesPayload(value: Record<string, unknown>): { content: string; usage: AiTokenUsage } | null {
  const outputText = typeof value.output_text === "string" ? value.output_text : collectOutputText(value.output);
  if (outputText === null) return null;
  return {
    content: outputText,
    usage: normalizeResponsesUsage(value.usage)
  };
}

function collectOutputText(value: unknown): string | null {
  if (!Array.isArray(value)) return null;
  const textParts: string[] = [];
  for (const item of value) {
    if (!isRecord(item) || item.type !== "message" || !Array.isArray(item.content)) continue;
    for (const content of item.content) {
      if (isRecord(content) && content.type === "output_text" && typeof content.text === "string") {
        textParts.push(content.text);
      }
    }
  }
  return textParts.length > 0 ? textParts.join("") : null;
}

function normalizeChatUsage(value: unknown): AiTokenUsage {
  if (!isRecord(value)) {
    return {
      inputTokens: null,
      outputTokens: null,
      totalTokens: null
    };
  }
  return {
    inputTokens: nonNegativeInteger(value.prompt_tokens),
    outputTokens: nonNegativeInteger(value.completion_tokens),
    totalTokens: nonNegativeInteger(value.total_tokens)
  };
}

function normalizeResponsesUsage(value: unknown): AiTokenUsage {
  if (!isRecord(value)) {
    return { inputTokens: null, outputTokens: null, totalTokens: null };
  }
  return {
    inputTokens: nonNegativeInteger(value.input_tokens),
    outputTokens: nonNegativeInteger(value.output_tokens),
    totalTokens: nonNegativeInteger(value.total_tokens)
  };
}

function nonNegativeInteger(value: unknown): number | null {
  return Number.isSafeInteger(value) && (value as number) >= 0 ? (value as number) : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function composeAbortSignal(
  callerSignal: AbortSignal,
  timeoutMs: number
): {
  signal: AbortSignal;
  source: () => AbortSource;
  dispose: () => void;
} {
  const controller = new AbortController();
  let source: AbortSource = "none";

  const cancelFromCaller = () => {
    if (source !== "none") return;
    source = "caller";
    controller.abort(callerSignal.reason);
  };

  if (callerSignal.aborted) {
    cancelFromCaller();
  } else {
    callerSignal.addEventListener("abort", cancelFromCaller, { once: true });
  }

  const timeout = setTimeout(() => {
    if (source !== "none") return;
    source = "timeout";
    controller.abort(new Error("model provider timeout"));
  }, timeoutMs);
  timeout.unref();

  return {
    signal: controller.signal,
    source: () => source,
    dispose: () => {
      clearTimeout(timeout);
      callerSignal.removeEventListener("abort", cancelFromCaller);
    }
  };
}
