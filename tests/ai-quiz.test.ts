import assert from "node:assert/strict";
import test from "node:test";
import { AuthorizationError, type OrganizationPermission } from "../src/lib/authorization-core.ts";
import {
  AiGeneratorError,
  defaultAiModel,
  type AiGenerationInput,
  type AiGenerationStore,
  type AiGenerator,
} from "../src/lib/ai-generation-core.ts";
import {
  AI_QUIZ_MAX_TEXT_CHARACTERS,
  buildAiQuizInput,
  createAiQuizHandlers,
  parseAiQuizRequest,
  validateAiCrossword,
  validateAiQuiz,
  type AiQuizSourceContent,
  type AiQuizStore,
} from "../src/lib/ai-quiz-core.ts";
import type { TenantContext } from "../src/lib/tenant-context-core.ts";

const organizationId = "dc14fd7e-dd80-4c69-8b61-b1816c6627c6";
const userId = "5aa6d920-65d1-4d2e-97c0-7b236f40d8ef";
const courseId = "2efc943b-32ac-4af9-8db7-8d5bfa9cc6aa";
const quizLessonId = "6f1d2c49-6a8e-4b38-9f43-5ad0a7a0f0a1";
const textLessonId = "0b9a6a52-4f7e-4b7f-8a43-1d3e9b8f2c10";
const pdfLessonId = "8c3e1f0a-2b4d-4c6e-9f8a-7b6c5d4e3f21";
const address = { courseId, lessonId: quizLessonId };
const fixedRandom = () => 0;

const validRequest = { sourceLessonIds: [textLessonId], questionCount: 3, difficulty: "medium", language: "tr" };

test("AI quiz requests are bounded and need real lesson ids", () => {
  assert.deepEqual(parseAiQuizRequest(validRequest), validRequest);
  assert.equal(parseAiQuizRequest({ ...validRequest, sourceLessonIds: [] }), null);
  assert.equal(parseAiQuizRequest({ ...validRequest, sourceLessonIds: [textLessonId, textLessonId] }), null);
  assert.equal(parseAiQuizRequest({ ...validRequest, sourceLessonIds: ["../etc"] }), null);
  assert.equal(parseAiQuizRequest({ ...validRequest, sourceLessonIds: Array.from({ length: 6 }, () => crypto.randomUUID()) }), null);
  assert.equal(parseAiQuizRequest({ ...validRequest, questionCount: 2 }), null);
  assert.equal(parseAiQuizRequest({ ...validRequest, questionCount: 21 }), null);
  assert.equal(parseAiQuizRequest({ ...validRequest, difficulty: "extreme" }), null);
  assert.equal(parseAiQuizRequest({ ...validRequest, language: "en" }), null);
  assert.equal(parseAiQuizRequest({ ...validRequest, studentNames: ["Ayşe"] }), null);
});

test("the prompt carries only lesson content and options; pdfs go as documents", () => {
  const sources: AiQuizSourceContent[] = [
    { id: textLessonId, title: "De \"cel\"", kind: "text", text: "Een cel heeft een kern." },
    { id: pdfLessonId, title: "Fotosynthese", kind: "pdf", bytes: new Uint8Array([37, 80, 68, 70]) },
  ];
  const input = buildAiQuizInput(sources, { sourceLessonIds: [textLessonId, pdfLessonId], questionCount: 5, difficulty: "easy", language: "tr" });
  assert.match(input.prompt, /Maak 5 vragen in het Turks/);
  assert.match(input.prompt, /- SINGLE:/);
  assert.doesNotMatch(input.prompt, /- OPEN:/);
  assert.match(input.prompt, /<les titel="De 'cel'">\nEen cel heeft een kern\.\n<\/les>/);
  assert.match(input.prompt, /Bijgevoegde pdf-lessen: Fotosynthese/);
  assert.match(input.system, /uitsluitend informatie uit de meegegeven lesinhoud/);
  assert.deepEqual(input.documents?.map(({ title, mediaType }) => [title, mediaType]), [["Fotosynthese", "application/pdf"]]);
});

test("generated quizzes follow the normal quiz rules and get shuffled options", () => {
  const output = { questions: [{ type: "SINGLE", prompt: "Wat heeft een cel?", options: ["Een kern", "Wielen", "Vleugels", "Een motor"], correctIndexes: [0], modelAnswer: "" }] };
  const [question] = validateAiQuiz(output, 3, fixedRandom)!;
  assert.ok(question && "correctIndex" in question && question.type !== "TRUE_FALSE");
  assert.equal(question.options[question.correctIndex], "Een kern");
  assert.notEqual(question.correctIndex, 0);
  assert.equal(validateAiQuiz({ questions: [] }, 3), null);
  assert.equal(validateAiQuiz({ questions: [{ type: "SINGLE", prompt: "?", options: ["a", "a"], correctIndexes: [0], modelAnswer: "" }] }, 3), null);
  assert.equal(validateAiQuiz({ questions: [{ type: "SINGLE", prompt: "?", options: ["a", "b"], correctIndexes: [0, 1], modelAnswer: "" }] }, 3), null);
  assert.equal(validateAiQuiz({ questions: Array.from({ length: 4 }, () => output.questions[0]) }, 3), null);
});

class Store implements AiQuizStore {
  editable = true;
  sources: AiQuizSourceContent[] = [{ id: textLessonId, title: "Cel", kind: "text", text: "Een cel heeft een kern." }];
  applied: string[] = [];
  async target(org: string, target: typeof address) {
    return org === organizationId && target.lessonId === quizLessonId ? { editable: this.editable } : null;
  }
  async listSources() { return []; }
  async loadSources(org: string, course: string, ids: string[]) {
    return org === organizationId && course === courseId ? this.sources.filter((source) => ids.includes(source.id)) : [];
  }
  async markApplied(org: string, id: string, user: string) {
    if (org !== organizationId || user !== userId || id !== "11111111-1111-4111-8111-111111111111") return false;
    this.applied.push(id);
    return true;
  }
}

function generationStore(enabled = true): AiGenerationStore & { completions: unknown[] } {
  return {
    completions: [],
    async getSettings() { return { enabled, monthlyBudgetCents: 1_000, dailyLimitPerMember: 20, model: null }; },
    async saveSettings(_org, settings) { return settings; },
    async usage() { return { monthCostMicroUsd: 0, monthGenerations: 0 }; },
    async reserve() { return enabled ? { kind: "reserved" as const, id: "11111111-1111-4111-8111-111111111111" } : { kind: "disabled" as const }; },
    async complete(_org, _id, completion) { this.completions.push(completion); },
  };
}

function generator(output: unknown | Error): AiGenerator & { inputs: AiGenerationInput[] } {
  return {
    model: defaultAiModel,
    inputs: [],
    async countInputTokens() { return 1_000; },
    async generate(input) {
      this.inputs.push(input);
      if (output instanceof Error) throw output;
      return { model: defaultAiModel, output, inputTokens: 4_000, outputTokens: 2_000 };
    },
  };
}

function handlers(store: Store, ai: AiGenerator | null, role: TenantContext["role"] = "COACH", generations = generationStore()) {
  const tenant = async (): Promise<TenantContext> => ({ userId, organizationId, role });
  const requirePermission = async (_org: string, permission: OrganizationPermission) => {
    if (permission === "MANAGE_COURSES" && role === "MEMBER") throw new AuthorizationError("forbidden");
  };
  return createAiQuizHandlers({
    requireTenantContext: tenant,
    requirePermission,
    getQuizStore: async () => store,
    generation: { requireTenantContext: tenant, requirePermission, getStore: async () => generations, getGenerator: () => ai },
    random: fixedRandom,
    isTrustedRequest: () => true,
    readBody: (request) => request.json(),
  });
}

const post = (body: unknown) => new Request("https://lms.test/ai", { method: "POST", body: JSON.stringify(body) });
const goodOutput = { questions: Array.from({ length: 3 }, (_, index) => ({
  type: "SINGLE", prompt: `Vraag ${index + 1}?`, options: ["Juist", "Fout 1", "Fout 2", "Fout 3"], correctIndexes: [0], modelAnswer: "",
})) };

test("a teacher gets a validated quiz draft from the lesson content", async () => {
  const ai = generator(goodOutput);
  const generations = generationStore();
  const response = await handlers(new Store(), ai, "COACH", generations).generate(post(validRequest), address);
  assert.equal(response.status, 200);
  const body = await response.json() as { generationId: string; questions: Array<{ options: string[]; correctIndex: number }> };
  assert.equal(body.generationId, "11111111-1111-4111-8111-111111111111");
  assert.equal(body.questions.length, 3);
  for (const question of body.questions) assert.equal(question.options[question.correctIndex], "Juist");
  assert.match(ai.inputs[0]!.prompt, /Een cel heeft een kern/);
  assert.equal((generations.completions[0] as { status: string }).status, "DRAFT");
});

test("AI quiz requests are refused safely", async () => {
  const ai = generator(goodOutput);
  assert.equal((await handlers(new Store(), ai, "MEMBER").generate(post(validRequest), address)).status, 403);
  assert.equal((await handlers(new Store(), ai).generate(post({ ...validRequest, questionCount: 99 }), address)).status, 400);
  assert.equal((await handlers(new Store(), ai).generate(post(validRequest), { courseId, lessonId: textLessonId })).status, 404);

  const locked = new Store();
  locked.editable = false;
  assert.equal((await handlers(locked, ai).generate(post(validRequest), address)).status, 409);

  const foreign = { ...validRequest, sourceLessonIds: [pdfLessonId] };
  const missing = await handlers(new Store(), ai).generate(post(foreign), address);
  assert.equal(missing.status, 422);
  assert.deepEqual(await missing.json(), { error: "ai_source_unavailable" });

  const large = new Store();
  large.sources = [{ id: textLessonId, title: "Groot", kind: "text", text: "x".repeat(AI_QUIZ_MAX_TEXT_CHARACTERS + 1) }];
  assert.equal((await handlers(large, ai).generate(post(validRequest), address)).status, 413);

  assert.equal((await handlers(new Store(), null).generate(post(validRequest), address)).status, 503);
  const disabled = await handlers(new Store(), ai, "COACH", generationStore(false)).generate(post(validRequest), address);
  assert.equal(disabled.status, 403);
  assert.deepEqual(await disabled.json(), { error: "ai_disabled" });

  const invalid = await handlers(new Store(), generator({ questions: [] })).generate(post(validRequest), address);
  assert.equal(invalid.status, 502);
  const refused = await handlers(new Store(), generator(new AiGeneratorError("refused"))).generate(post(validRequest), address);
  assert.equal(refused.status, 422);
  // No AI call happens for rejected requests.
  assert.equal(ai.inputs.length, 0);
});

test("saving an AI draft marks it as applied for its own author only", async () => {
  const store = new Store();
  const apply = handlers(store, null);
  const ok = await apply.apply(new Request("https://lms.test", { method: "POST" }), "11111111-1111-4111-8111-111111111111");
  assert.equal(ok.status, 200);
  assert.deepEqual(store.applied, ["11111111-1111-4111-8111-111111111111"]);
  assert.equal((await apply.apply(new Request("https://lms.test", { method: "POST" }), crypto.randomUUID())).status, 404);
  assert.equal((await apply.apply(new Request("https://lms.test", { method: "POST" }), "not-an-id")).status, 404);
  assert.equal((await handlers(store, null, "MEMBER").apply(new Request("https://lms.test", { method: "POST" }), "11111111-1111-4111-8111-111111111111")).status, 403);
});

test("a toets or examen may use more lessons and up to 40 questions", () => {
  const ids = Array.from({ length: 30 }, () => crypto.randomUUID());
  const exam = parseAiQuizRequest({ ...validRequest, sourceLessonIds: ids, questionCount: 40, kind: "EXAM" });
  assert.equal(exam?.kind, "EXAM");
  assert.equal(exam?.sourceLessonIds.length, 30);
  assert.equal(parseAiQuizRequest({ ...validRequest, kind: "QUIZ" })?.kind, undefined);
  assert.equal(parseAiQuizRequest({ ...validRequest, questionCount: 40, kind: "TEST" }), null);
  assert.equal(parseAiQuizRequest({ ...validRequest, questionCount: 20, kind: "TEST" })?.kind, "TEST");
  assert.equal(parseAiQuizRequest({ ...validRequest, sourceLessonIds: ids.slice(0, 6) }), null);
  assert.equal(parseAiQuizRequest({ ...validRequest, sourceLessonIds: [...ids, crypto.randomUUID()], kind: "EXAM" }), null);
  assert.equal(parseAiQuizRequest({ ...validRequest, kind: "FINAL" }), null);

  const sources: AiQuizSourceContent[] = [{ id: textLessonId, title: "Cel", kind: "text", text: "Een cel heeft een kern." }];
  const input = buildAiQuizInput(sources, exam!);
  assert.match(input.prompt, /Dit is een examen over meerdere lessen/);
  assert.equal(input.maxTokens, 32_000);
  assert.equal(buildAiQuizInput(sources, { ...validRequest, difficulty: "medium", language: "nl" }).maxTokens, 16_000);
  const many = { questions: Array.from({ length: 40 }, (_, index) => ({
    type: "SINGLE", prompt: `Vraag ${index + 1}?`, options: ["Juist", "Fout"], correctIndexes: [0], modelAnswer: "",
  })) };
  assert.equal(validateAiQuiz(many, 40, fixedRandom)?.length, 40);
});

test("the AI supplies crossword words and clues; unusable words are dropped", () => {
  const request = parseAiQuizRequest({ ...validRequest, questionCount: 12, kind: "CROSSWORD" })!;
  assert.equal(request.kind, "CROSSWORD");
  assert.equal(parseAiQuizRequest({ ...validRequest, kind: "CROSSWORD", questionTypes: ["OPEN"] }), null);
  assert.equal(parseAiQuizRequest({ ...validRequest, questionCount: 31, kind: "CROSSWORD" }), null);
  assert.equal(parseAiQuizRequest({ ...validRequest, sourceLessonIds: Array.from({ length: 6 }, () => crypto.randomUUID()), kind: "CROSSWORD" }), null);

  const sources: AiQuizSourceContent[] = [{ id: textLessonId, title: "Cel", kind: "text", text: "Een cel heeft een kern." }];
  const input = buildAiQuizInput(sources, request);
  assert.match(input.prompt, /kruiswoordraadsel met 12 woorden/);
  assert.match(input.system, /alleen letters/);
  assert.deepEqual(Object.keys((input.schema as { properties: object }).properties), ["words"]);

  const output = { words: [
    { word: "kern", clue: "Midden van de cel" },
    { word: "KERN", clue: "Dubbel" },
    { word: "cel wand", clue: "Met spatie" },
    { word: "membraan", clue: "Vlies rond de cel" },
    { word: "x", clue: "Te kort" },
    { word: "eiwit", clue: "Bouwstof" },
    { word: "dna", clue: "Erfelijk materiaal" },
  ] };
  assert.deepEqual(validateAiCrossword(output, 3), [
    { type: "WORD", prompt: "Midden van de cel", word: "kern" },
    { type: "WORD", prompt: "Vlies rond de cel", word: "membraan" },
    { type: "WORD", prompt: "Bouwstof", word: "eiwit" },
  ]);
  assert.equal(validateAiCrossword({ words: output.words.slice(0, 3) }, 10), null);
  assert.equal(validateAiCrossword({ questions: [] }, 10), null);
});
