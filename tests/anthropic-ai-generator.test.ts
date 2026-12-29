import assert from "node:assert/strict";
import test from "node:test";
import { AiGeneratorError, type AiGenerationInput } from "../src/lib/ai-generation-core.ts";
import { createAnthropicAiGenerator } from "../src/lib/anthropic-ai-generator.ts";

const input: AiGenerationInput = { system: "Maak een quiz.", prompt: "Lesinhoud", schema: { type: "object" }, maxTokens: 4_000 };
const event = (type: string, data: object) => `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`;
const started = event("message_start", { message: {
  id: "msg_1", type: "message", role: "assistant", model: "claude-sonnet-5-5", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 100, output_tokens: 1 },
} });
const stream = (body: string) => new Response(body, { headers: { "content-type": "text/event-stream" } });

test("only an answer with an error status counts as free; after a broken connection the cost is unknown", async (t) => {
  t.mock.method(console, "error", () => {});
  const usageAfter = async (answer: () => Response | Promise<Response>) => {
    const fetched = t.mock.method(globalThis, "fetch", async () => answer());
    const generator = createAnthropicAiGenerator({ apiKey: "test", model: "claude-sonnet-5-5" });
    const error = await generator.generate(input).then(() => null, (reason: unknown) => reason);
    assert.ok(error instanceof AiGeneratorError);
    assert.equal(fetched.mock.callCount(), 1, "a retry could be billed twice");
    fetched.mock.restore();
    return error.usage;
  };
  assert.deepEqual(await usageAfter(() => Response.json({ type: "error", error: { type: "overloaded_error", message: "x" } }, { status: 529 })),
    { model: "claude-sonnet-5-5", inputTokens: 0, outputTokens: 0 });
  assert.equal(await usageAfter(() => { throw new TypeError("network"); }), null);
  assert.equal(await usageAfter(() => stream(started + event("error", { error: { type: "overloaded_error", message: "x" } }))), null);
  assert.equal(await usageAfter(() => stream(started)), null);
});

test("the request is measured with the same content that is sent", async (t) => {
  const bodies: Array<Record<string, unknown>> = [];
  t.mock.method(globalThis, "fetch", async (_url: unknown, init: RequestInit) => {
    bodies.push(JSON.parse(String(init.body)));
    if (bodies.length === 1) return Response.json({ input_tokens: 123 });
    return stream(started
      + event("content_block_start", { index: 0, content_block: { type: "text", text: "" } })
      + event("content_block_delta", { index: 0, delta: { type: "text_delta", text: "{\"a\":1}" } })
      + event("content_block_stop", { index: 0 })
      + event("message_delta", { delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 7 } })
      + event("message_stop", {}));
  });
  const generator = createAnthropicAiGenerator({ apiKey: "test", model: "claude-sonnet-5-5" });
  assert.equal(await generator.countInputTokens(input), 123);
  assert.deepEqual(await generator.generate(input), { model: "claude-sonnet-5-5", inputTokens: 100, outputTokens: 7, output: { a: 1 } });
  const { max_tokens, stream: streamed, ...sent } = bodies[1]!;
  assert.deepEqual(sent, bodies[0]);
  assert.deepEqual([max_tokens, streamed], [4_000, true]);
});
