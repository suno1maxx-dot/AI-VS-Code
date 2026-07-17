import {
  ChatMessage,
  CompletionRequest,
  CompletionResult,
  ProviderDescriptor,
  ProviderId,
} from '../../core/aiTypes';
import { estimateCostUsd } from './costs';

/**
 * Minimal HTTP chat clients for each wire protocol. Implemented on the
 * global `fetch` (Node ≥ 18) so the extension ships without SDK
 * dependencies. Every client returns a normalised CompletionResult.
 */

export interface ClientContext {
  descriptor: ProviderDescriptor;
  baseUrl: string;
  apiKey?: string;
  extra?: Record<string, string>;
}

export class ProviderHttpError extends Error {
  constructor(
    public readonly providerId: ProviderId,
    public readonly status: number,
    message: string,
  ) {
    super(`[${providerId}] HTTP ${status}: ${message}`);
  }
}

async function postJson(url: string, headers: Record<string, string>, body: unknown, providerId: ProviderId): Promise<any> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new ProviderHttpError(providerId, res.status, text.slice(0, 500));
  }
  return JSON.parse(text);
}

function finish(
  ctx: ClientContext,
  model: string,
  content: string,
  inputTokens: number,
  outputTokens: number,
  startedAt: number,
): CompletionResult {
  return {
    providerId: ctx.descriptor.id,
    model,
    content,
    inputTokens,
    outputTokens,
    latencyMs: Date.now() - startedAt,
    estimatedCostUsd: ctx.descriptor.local ? 0 : estimateCostUsd(model, inputTokens, outputTokens),
  };
}

/** OpenAI chat-completions protocol — also used by 12 compatible providers. */
async function completeOpenAI(ctx: ClientContext, req: CompletionRequest): Promise<CompletionResult> {
  const startedAt = Date.now();
  const isAzure = ctx.descriptor.id === 'azure-openai';
  const url = isAzure
    ? `${ctx.baseUrl}/openai/deployments/${ctx.extra?.deployment ?? req.model}/chat/completions?api-version=${ctx.extra?.apiVersion ?? '2024-06-01'}`
    : `${ctx.baseUrl}/chat/completions`;
  const headers: Record<string, string> = {};
  if (ctx.apiKey) {
    if (isAzure) headers['api-key'] = ctx.apiKey;
    else headers.authorization = `Bearer ${ctx.apiKey}`;
  }
  const data = await postJson(
    url,
    headers,
    {
      model: req.model,
      messages: req.messages,
      temperature: req.temperature ?? 0.4,
      max_tokens: req.maxTokens ?? 4096,
      ...(req.json ? { response_format: { type: 'json_object' } } : {}),
    },
    ctx.descriptor.id,
  );
  return finish(
    ctx,
    req.model,
    data.choices?.[0]?.message?.content ?? '',
    data.usage?.prompt_tokens ?? 0,
    data.usage?.completion_tokens ?? 0,
    startedAt,
  );
}

/** Anthropic Messages API. */
async function completeAnthropic(ctx: ClientContext, req: CompletionRequest): Promise<CompletionResult> {
  const startedAt = Date.now();
  const system = req.messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n');
  const messages = req.messages.filter((m) => m.role !== 'system');
  const data = await postJson(
    `${ctx.baseUrl}/v1/messages`,
    {
      'x-api-key': ctx.apiKey ?? '',
      'anthropic-version': '2023-06-01',
    },
    {
      model: req.model,
      system: system || undefined,
      messages,
      temperature: req.temperature ?? 0.4,
      max_tokens: req.maxTokens ?? 4096,
    },
    ctx.descriptor.id,
  );
  const content = (data.content ?? [])
    .filter((b: any) => b.type === 'text')
    .map((b: any) => b.text)
    .join('');
  return finish(ctx, req.model, content, data.usage?.input_tokens ?? 0, data.usage?.output_tokens ?? 0, startedAt);
}

/** Google Gemini generateContent API. */
async function completeGemini(ctx: ClientContext, req: CompletionRequest): Promise<CompletionResult> {
  const startedAt = Date.now();
  const system = req.messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n');
  const contents = req.messages
    .filter((m) => m.role !== 'system')
    .map((m: ChatMessage) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    }));
  const data = await postJson(
    `${ctx.baseUrl}/models/${req.model}:generateContent?key=${ctx.apiKey}`,
    {},
    {
      contents,
      ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
      generationConfig: {
        temperature: req.temperature ?? 0.4,
        maxOutputTokens: req.maxTokens ?? 4096,
      },
    },
    ctx.descriptor.id,
  );
  const content = data.candidates?.[0]?.content?.parts?.map((p: any) => p.text ?? '').join('') ?? '';
  return finish(
    ctx,
    req.model,
    content,
    data.usageMetadata?.promptTokenCount ?? 0,
    data.usageMetadata?.candidatesTokenCount ?? 0,
    startedAt,
  );
}

/** Cohere v2 chat API. */
async function completeCohere(ctx: ClientContext, req: CompletionRequest): Promise<CompletionResult> {
  const startedAt = Date.now();
  const data = await postJson(
    `${ctx.baseUrl}/chat`,
    { authorization: `Bearer ${ctx.apiKey}` },
    {
      model: req.model,
      messages: req.messages,
      temperature: req.temperature ?? 0.4,
      max_tokens: req.maxTokens ?? 4096,
    },
    ctx.descriptor.id,
  );
  const content = (data.message?.content ?? [])
    .filter((b: any) => b.type === 'text')
    .map((b: any) => b.text)
    .join('');
  return finish(
    ctx,
    req.model,
    content,
    data.usage?.tokens?.input_tokens ?? 0,
    data.usage?.tokens?.output_tokens ?? 0,
    startedAt,
  );
}

/**
 * AWS Bedrock requires SigV4 request signing, which needs the AWS SDK.
 * To keep the core dependency-free, Bedrock is routed through its
 * OpenAI-compatible gateway when the user configures one, otherwise we
 * fail with a clear message.
 */
async function completeBedrock(ctx: ClientContext, req: CompletionRequest): Promise<CompletionResult> {
  if (ctx.extra?.openaiCompatUrl) {
    return completeOpenAI({ ...ctx, baseUrl: ctx.extra.openaiCompatUrl }, req);
  }
  throw new Error(
    'AWS Bedrock: configure an OpenAI-compatible gateway URL (provider setting "openaiCompatUrl") ' +
      'or use a Bedrock access gateway. Direct SigV4 signing is not bundled.',
  );
}

export async function complete(ctx: ClientContext, req: CompletionRequest): Promise<CompletionResult> {
  switch (ctx.descriptor.protocol) {
    case 'openai':
      return completeOpenAI(ctx, req);
    case 'anthropic':
      return completeAnthropic(ctx, req);
    case 'gemini':
      return completeGemini(ctx, req);
    case 'cohere':
      return completeCohere(ctx, req);
    case 'bedrock':
      return completeBedrock(ctx, req);
  }
}
