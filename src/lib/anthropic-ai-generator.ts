import Anthropic from "@anthropic-ai/sdk";
import { AiGeneratorError, type AiGenerationInput, type AiGenerator } from "./ai-generation-core.ts";
import { logFailure } from "./log-failure.ts";

/**
 * Claude-backed generator. Only course content and the teacher's options are sent;
 * the response is constrained to the given JSON schema (structured outputs).
 */
export function createAnthropicAiGenerator({ apiKey, model }: { apiKey: string; model: string }): AiGenerator {
  const client = new Anthropic({ apiKey });
  const message = ({ system, prompt, schema, documents = [] }: AiGenerationInput) => ({
    model,
    system,
    messages: [{
      role: "user" as const,
      content: [
        ...documents.map((document): Anthropic.ContentBlockParam => ({
          type: "document",
          title: document.title,
          source: { type: "base64", media_type: document.mediaType, data: Buffer.from(document.data).toString("base64") },
        })),
        { type: "text" as const, text: prompt },
      ],
    }],
    output_config: { effort: "medium" as const, format: { type: "json_schema" as const, schema } },
  });
  const failed = (error: unknown) => {
    if (!(error instanceof Anthropic.AnthropicError)) return error;
    logFailure("AI provider request failed.", error);
    // An answer with an error status is never billed; after a lost connection the cost is unknown.
    const refusedByStatus = error instanceof Anthropic.APIError && error.status !== undefined;
    return new AiGeneratorError("unavailable", refusedByStatus ? { model, inputTokens: 0, outputTokens: 0 } : null);
  };

  return {
    model,
    async countInputTokens(input) {
      try {
        return (await client.messages.countTokens(message(input))).input_tokens;
      } catch (error) {
        throw failed(error);
      }
    },
    async generate(input) {
      let response: Anthropic.Message;
      try {
        // Streaming keeps long generations clear of HTTP timeouts. No automatic retry: it could be billed twice.
        response = await client.messages.stream({ ...message(input), max_tokens: input.maxTokens }, { maxRetries: 0 }).finalMessage();
      } catch (error) {
        throw failed(error);
      }

      const usage = {
        model,
        inputTokens: response.usage.input_tokens
          + (response.usage.cache_creation_input_tokens ?? 0)
          + (response.usage.cache_read_input_tokens ?? 0),
        outputTokens: response.usage.output_tokens,
      };
      if (response.stop_reason === "refusal") throw new AiGeneratorError("refused", usage);
      if (response.stop_reason === "max_tokens") throw new AiGeneratorError("invalid_output", usage);

      const text = response.content
        .flatMap((block) => (block.type === "text" ? [block.text] : []))
        .join("");
      try {
        return { ...usage, output: JSON.parse(text) as unknown };
      } catch {
        throw new AiGeneratorError("invalid_output", usage);
      }
    },
  };
}
