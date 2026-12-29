import Anthropic from "@anthropic-ai/sdk";
import { AiGeneratorError, type AiGenerator } from "./ai-generation-core.ts";
import { logFailure } from "./log-failure.ts";

/**
 * Claude-backed generator. Only course content and the teacher's options are sent;
 * the response is constrained to the given JSON schema (structured outputs).
 */
export function createAnthropicAiGenerator({ apiKey, model }: { apiKey: string; model: string }): AiGenerator {
  const client = new Anthropic({ apiKey });
  return {
    model,
    async generate({ system, prompt, schema, maxTokens, documents = [] }) {
      const content: Anthropic.ContentBlockParam[] = [
        ...documents.map((document): Anthropic.ContentBlockParam => ({
          type: "document",
          title: document.title,
          source: { type: "base64", media_type: document.mediaType, data: Buffer.from(document.data).toString("base64") },
        })),
        { type: "text", text: prompt },
      ];
      let response: Anthropic.Message;
      try {
        // Streaming keeps long generations clear of HTTP timeouts.
        response = await client.messages.stream({
          model,
          max_tokens: maxTokens,
          system,
          messages: [{ role: "user", content }],
          output_config: { effort: "medium", format: { type: "json_schema", schema } },
        }).finalMessage();
      } catch (error) {
        if (error instanceof Anthropic.APIError || error instanceof Anthropic.AnthropicError) {
          logFailure("AI provider request failed.", error);
          throw new AiGeneratorError("unavailable");
        }
        throw error;
      }

      const usage = {
        model: response.model,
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
