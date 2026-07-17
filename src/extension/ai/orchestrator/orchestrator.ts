import {
  ChatMessage,
  CompletionResult,
  OrchestrationRequest,
  OrchestrationResult,
  ProviderId,
  ScoredCandidate,
  TaskKind,
} from '../../../core/aiTypes';
import { ProviderRegistry } from '../providerRegistry';
import { classifyTask, FIVEM_BASE_SYSTEM, ROLE_PROMPTS, roleForTask } from './prompts';
import { rank } from './scoring';

interface Target {
  providerId: ProviderId;
  model: string;
}

/**
 * The AI Orchestrator: dispatches a request to one or several models
 * according to the selected mode, then scores / fuses the candidates.
 *
 * Modes:
 *  - single:       best-priority provider only.
 *  - multi:        every active provider answers; best score wins.
 *  - auto-router:  the task is classified and routed to the provider
 *                  best suited for that task kind.
 *  - expert-team:  architect → coder → optimizer → security pipeline
 *                  spread across providers, then fused.
 *  - debate:       two providers answer, each critiques the other, a
 *                  judge produces the final answer.
 *  - code-review:  one provider answers, another reviews and corrects.
 */
export class Orchestrator {
  constructor(private readonly registry: ProviderRegistry) {}

  /** Preference table used by the auto-router (first match wins). */
  private static ROUTER_PREFERENCES: Record<TaskKind, ProviderId[]> = {
    architecture: ['anthropic', 'openai', 'gemini', 'openrouter'],
    codegen: ['anthropic', 'deepseek', 'openai', 'mistral', 'openrouter'],
    optimization: ['deepseek', 'openrouter', 'anthropic', 'groq'],
    ui: ['gemini', 'anthropic', 'openai'],
    security: ['anthropic', 'openai', 'deepseek'],
    debug: ['anthropic', 'openai', 'deepseek', 'groq'],
    documentation: ['gemini', 'openai', 'mistral'],
    general: ['anthropic', 'openai', 'openrouter', 'ollama'],
  };

  private async targets(): Promise<Target[]> {
    const active = await this.registry.activeProviders();
    return active
      .filter((a) => a.settings.models.length > 0)
      .map((a) => ({ providerId: a.descriptor.id, model: a.settings.models[0] }));
  }

  private async pickForTask(kind: TaskKind): Promise<Target> {
    const targets = await this.targets();
    if (targets.length === 0) {
      throw new Error('No active AI provider. Enable a provider and set its API key first.');
    }
    for (const preferred of Orchestrator.ROUTER_PREFERENCES[kind]) {
      const found = targets.find((t) => t.providerId === preferred);
      if (found) return found;
    }
    return targets[0];
  }

  private buildMessages(system: string, request: OrchestrationRequest, extraUser?: string): ChatMessage[] {
    const messages: ChatMessage[] = [{ role: 'system', content: system }];
    if (request.context) {
      messages.push({ role: 'user', content: `Project context:\n${request.context}` });
      messages.push({ role: 'assistant', content: 'Context noted. Ready for the task.' });
    }
    messages.push({ role: 'user', content: extraUser ?? request.prompt });
    return messages;
  }

  private async ask(target: Target, system: string, request: OrchestrationRequest, extraUser?: string): Promise<CompletionResult> {
    return this.registry.complete(target.providerId, {
      model: target.model,
      messages: this.buildMessages(system, request, extraUser),
    });
  }

  async run(request: OrchestrationRequest): Promise<OrchestrationResult> {
    const startedAt = Date.now();
    const kind = request.taskKind ?? classifyTask(request.prompt);

    let candidates: ScoredCandidate[];
    let final: string;
    let contributions: Record<string, string> | undefined;

    switch (request.mode) {
      case 'single': {
        const targets = await this.targets();
        if (targets.length === 0) throw new Error('No active AI provider configured.');
        const result = await this.ask(targets[0], FIVEM_BASE_SYSTEM, request);
        candidates = rank([result]);
        final = result.content;
        break;
      }

      case 'auto-router': {
        const target = await this.pickForTask(kind);
        const result = await this.ask(target, roleForTask(kind), request);
        candidates = rank([result]);
        final = result.content;
        break;
      }

      case 'multi': {
        const targets = await this.targets();
        if (targets.length === 0) throw new Error('No active AI provider configured.');
        const settled = await Promise.allSettled(
          targets.map((t) => this.ask(t, roleForTask(kind), request)),
        );
        const results = settled
          .filter((s): s is PromiseFulfilledResult<CompletionResult> => s.status === 'fulfilled')
          .map((s) => s.value);
        if (results.length === 0) throw new Error('All providers failed.');
        candidates = rank(results);
        final = candidates[0].result.content;
        break;
      }

      case 'expert-team': {
        const architect = await this.pickForTask('architecture');
        const plan = await this.ask(architect, ROLE_PROMPTS.architect, request);

        const coder = await this.pickForTask('codegen');
        const code = await this.ask(
          coder,
          ROLE_PROMPTS.coder,
          request,
          `Architecture plan from the lead architect:\n\n${plan.content}\n\nTask: ${request.prompt}\n\nImplement it fully.`,
        );

        const optimizer = await this.pickForTask('optimization');
        const optimized = await this.ask(
          optimizer,
          ROLE_PROMPTS.optimizer,
          request,
          `Optimise this implementation. Return the full improved code.\n\n${code.content}`,
        );

        const auditor = await this.pickForTask('security');
        const audit = await this.ask(
          auditor,
          ROLE_PROMPTS.security,
          request,
          `Audit this implementation and list fixes.\n\n${optimized.content}`,
        );

        contributions = {
          [`architect (${architect.providerId})`]: plan.content,
          [`coder (${coder.providerId})`]: code.content,
          [`optimizer (${optimizer.providerId})`]: optimized.content,
          [`security (${auditor.providerId})`]: audit.content,
        };
        candidates = rank([plan, code, optimized, audit]);
        final = `${optimized.content}\n\n---\n\n## Security review\n\n${audit.content}`;
        break;
      }

      case 'debate': {
        const targets = await this.targets();
        if (targets.length < 2) throw new Error('Debate mode needs at least 2 active providers.');
        const [a, b] = targets;
        const [answerA, answerB] = await Promise.all([
          this.ask(a, roleForTask(kind), request),
          this.ask(b, roleForTask(kind), request),
        ]);
        const critique = `Task: ${request.prompt}\n\nAnswer A (${a.providerId}):\n${answerA.content}\n\nAnswer B (${b.providerId}):\n${answerB.content}\n\nCompare both answers, point out defects in each, then produce the best possible final answer.`;
        const judge = await this.ask(a, ROLE_PROMPTS.reviewer, request, critique);
        candidates = rank([answerA, answerB, judge]);
        final = judge.content;
        contributions = {
          [`debater A (${a.providerId})`]: answerA.content,
          [`debater B (${b.providerId})`]: answerB.content,
        };
        break;
      }

      case 'code-review': {
        const coder = await this.pickForTask('codegen');
        const draft = await this.ask(coder, ROLE_PROMPTS.coder, request);
        const targets = await this.targets();
        const reviewer = targets.find((t) => t.providerId !== coder.providerId) ?? coder;
        const review = await this.ask(
          reviewer,
          ROLE_PROMPTS.reviewer,
          request,
          `Task: ${request.prompt}\n\nCandidate implementation:\n${draft.content}\n\nReview it and output the corrected final version.`,
        );
        candidates = rank([draft, review]);
        final = review.content;
        contributions = {
          [`coder (${coder.providerId})`]: draft.content,
          [`reviewer (${reviewer.providerId})`]: review.content,
        };
        break;
      }
    }

    const totalCostUsd = candidates.reduce((sum, c) => sum + c.result.estimatedCostUsd, 0);
    return {
      mode: request.mode,
      final,
      candidates,
      totalCostUsd,
      totalLatencyMs: Date.now() - startedAt,
      contributions,
    };
  }
}
