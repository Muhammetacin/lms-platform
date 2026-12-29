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
import type { AiQuizSourceContent } from "../src/lib/ai-quiz-core.ts";
import {
  AI_TASK_MAX_INSTRUCTION_CHARACTERS,
  buildAiTaskInput,
  createAiTaskHandlers,
  parseAiTaskRequest,
  parseTaskDraft,
  validateAiTask,
  type AiTaskStore,
  type SaveTaskResult,
  type TaskAuthoringAddress,
  type TaskDraft,
} from "../src/lib/ai-task-core.ts";
import type { TenantContext } from "../src/lib/tenant-context-core.ts";

const organizationId = "dc14fd7e-dd80-4c69-8b61-b1816c6627c6";
const userId = "5aa6d920-65d1-4d2e-97c0-7b236f40d8ef";
const courseId = "2efc943b-32ac-4af9-8db7-8d5bfa9cc6aa";
const taskLessonId = "6f1d2c49-6a8e-4b38-9f43-5ad0a7a0f0a1";
const textLessonId = "0b9a6a52-4f7e-4b7f-8a43-1d3e9b8f2c10";
const pdfLessonId = "8c3e1f0a-2b4d-4c6e-9f8a-7b6c5d4e3f21";
const generationId = "11111111-1111-4111-8111-111111111111";
const address = { courseId, lessonId: taskLessonId };

const validRequest = { sourceLessonIds: [textLessonId], difficulty: "medium", language: "nl", focus: "  Laat een eigen voorbeeld uitwerken.  " };
const goodOutput = {
  instructions: "Leg in je eigen woorden uit wat een cel is.\n- Noem de kern.\n- Geef een voorbeeld.",
  criteria: ["De leerling noemt de kern van de cel.", "De leerling geeft een juist eigen voorbeeld."],
};

test("AI task requests are bounded and carry only lesson ids and teacher options", () => {
  assert.deepEqual(parseAiTaskRequest(validRequest), { ...validRequest, focus: "Laat een eigen voorbeeld uitwerken." });
  assert.deepEqual(parseAiTaskRequest({ ...validRequest, focus: undefined }), { ...validRequest, focus: null });
  assert.equal(parseAiTaskRequest({ ...validRequest, focus: "   " })?.focus, null);
  assert.equal(parseAiTaskRequest({ ...validRequest, focus: "x".repeat(501) }), null);
  assert.equal(parseAiTaskRequest({ ...validRequest, sourceLessonIds: [] }), null);
  assert.equal(parseAiTaskRequest({ ...validRequest, sourceLessonIds: [textLessonId, textLessonId] }), null);
  assert.equal(parseAiTaskRequest({ ...validRequest, difficulty: "extreme" }), null);
  assert.equal(parseAiTaskRequest({ ...validRequest, language: "en" }), null);
  assert.equal(parseAiTaskRequest({ ...validRequest, submissions: ["Ayşe schreef…"] }), null);
});

test("the task prompt uses lesson content, the teacher's focus and pdf documents", () => {
  const sources: AiQuizSourceContent[] = [
    { id: textLessonId, title: "De \"cel\"", kind: "text", text: "Een cel heeft een kern." },
    { id: pdfLessonId, title: "Fotosynthese", kind: "pdf", bytes: new Uint8Array([37, 80, 68, 70]) },
  ];
  const input = buildAiTaskInput(sources, { sourceLessonIds: [textLessonId, pdfLessonId], difficulty: "hard", language: "tr", focus: "Vergelijk twee cellen." });
  assert.match(input.prompt, /Maak één opdracht met beoordelingscriteria in het Turks/);
  assert.match(input.prompt, /<aandachtspunt>\nVergelijk twee cellen\.\n<\/aandachtspunt>/);
  assert.match(input.prompt, /<les titel="De 'cel'">\nEen cel heeft een kern\.\n<\/les>/);
  assert.match(input.prompt, /Bijgevoegde pdf-lessen: Fotosynthese/);
  assert.match(input.system, /uitsluitend op de meegegeven lesinhoud/);
  assert.deepEqual(input.documents?.map(({ title }) => title), ["Fotosynthese"]);
  assert.doesNotMatch(buildAiTaskInput(sources, { ...parseAiTaskRequest(validRequest)!, focus: null }).prompt, /aandachtspunt/);
});

test("generated tasks need instructions and 2 to 8 short criteria", () => {
  assert.deepEqual(validateAiTask({ ...goodOutput, criteria: ["  De   leerling noemt de kern. ", "Een voorbeeld."] }), {
    instructions: goodOutput.instructions,
    criteria: ["De leerling noemt de kern.", "Een voorbeeld."],
  });
  assert.equal(validateAiTask({ ...goodOutput, instructions: "  " }), null);
  assert.equal(validateAiTask({ ...goodOutput, instructions: "x".repeat(AI_TASK_MAX_INSTRUCTION_CHARACTERS + 1) }), null);
  assert.equal(validateAiTask({ ...goodOutput, criteria: ["Eén"] }), null);
  assert.equal(validateAiTask({ ...goodOutput, criteria: Array.from({ length: 9 }, () => "Criterium") }), null);
  assert.equal(validateAiTask({ ...goodOutput, criteria: ["ok", "x".repeat(301)] }), null);
  assert.equal(validateAiTask({ ...goodOutput, criteria: ["ok", ""] }), null);
  assert.equal(validateAiTask({ ...goodOutput, extra: true }), null);
});

test("the teacher's saved task is validated", () => {
  assert.deepEqual(parseTaskDraft({ instructions: " Doe dit. ", criteria: [] }), { instructions: "Doe dit.", criteria: [], aiGenerationId: null });
  assert.equal(parseTaskDraft({ instructions: "Doe dit.", criteria: [], aiGenerationId: generationId })?.aiGenerationId, generationId);
  assert.equal(parseTaskDraft({ instructions: "", criteria: [] }), null);
  assert.equal(parseTaskDraft({ instructions: "Doe dit.", criteria: Array.from({ length: 13 }, () => "c") }), null);
  assert.equal(parseTaskDraft({ instructions: "Doe dit.", criteria: [], aiGenerationId: "x" }), null);
  assert.equal(parseTaskDraft({ instructions: "Doe dit.", criteria: [], learnerId: userId }), null);
});

class Store implements AiTaskStore {
  editable = true;
  sources: AiQuizSourceContent[] = [{ id: textLessonId, title: "Cel", kind: "text", text: "Een cel heeft een kern." }];
  saved: Array<{ task: TaskDraft; generationId: string | null }> = [];
  async getForAuthoring(org: string, target: TaskAuthoringAddress) {
    return org === organizationId && target.lessonId === taskLessonId
      ? { title: "Taak", instructions: "", criteria: [], editable: this.editable }
      : null;
  }
  async listSources() { return []; }
  async loadSources(org: string, course: string, ids: string[]) {
    return org === organizationId && course === courseId ? this.sources.filter((source) => ids.includes(source.id)) : [];
  }
  async save(org: string, user: string, target: TaskAuthoringAddress, task: TaskDraft, generation: string | null): Promise<SaveTaskResult> {
    if (org !== organizationId || target.lessonId !== taskLessonId) return "task_not_found";
    if (!this.editable) return "published_course_structure_locked";
    if (generation && (generation !== generationId || user !== userId)) return "ai_generation_not_found";
    this.saved.push({ task, generationId: generation });
    return "saved";
  }
}

function generationStore(enabled = true): AiGenerationStore & { completions: unknown[]; kinds: string[] } {
  return {
    completions: [],
    kinds: [],
    async getSettings() { return { enabled, monthlyBudgetCents: 1_000, dailyLimitPerMember: 20, model: null }; },
    async saveSettings(_org, settings) { return settings; },
    async usage() { return { monthCostMicroUsd: 0, monthGenerations: 0 }; },
    async reserve(_org, reservation) {
      this.kinds.push(reservation.kind);
      return enabled ? { kind: "reserved" as const, id: generationId } : { kind: "disabled" as const };
    },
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
      return { model: defaultAiModel, output, inputTokens: 3_000, outputTokens: 1_000 };
    },
  };
}

function handlers(store: Store, ai: AiGenerator | null, role: TenantContext["role"] = "COACH", generations = generationStore()) {
  const tenant = async (): Promise<TenantContext> => ({ userId, organizationId, role });
  const requirePermission = async (_org: string, permission: OrganizationPermission) => {
    if (permission === "MANAGE_COURSES" && role === "MEMBER") throw new AuthorizationError("forbidden");
  };
  return createAiTaskHandlers({
    requireTenantContext: tenant,
    requirePermission,
    getTaskStore: async () => store,
    generation: { requireTenantContext: tenant, requirePermission, getStore: async () => generations, getGenerator: () => ai },
    isTrustedRequest: () => true,
    readBody: (request) => request.json(),
  });
}

const send = (body: unknown, method = "POST") => new Request("https://lms.test/ai", { method, body: JSON.stringify(body) });

test("a teacher gets a validated task draft with criteria", async () => {
  const ai = generator(goodOutput);
  const generations = generationStore();
  const response = await handlers(new Store(), ai, "COACH", generations).generate(send(validRequest), address);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { generationId, ...goodOutput });
  assert.deepEqual(generations.kinds, ["TASK"]);
  assert.match(ai.inputs[0]!.prompt, /Een cel heeft een kern/);
  assert.match(ai.inputs[0]!.prompt, /Laat een eigen voorbeeld uitwerken/);
  assert.equal((generations.completions[0] as { status: string }).status, "DRAFT");
});

test("AI task requests are refused safely", async () => {
  const ai = generator(goodOutput);
  assert.equal((await handlers(new Store(), ai, "MEMBER").generate(send(validRequest), address)).status, 403);
  assert.equal((await handlers(new Store(), ai).generate(send({ ...validRequest, language: "en" }), address)).status, 400);
  assert.equal((await handlers(new Store(), ai).generate(send(validRequest), { courseId, lessonId: textLessonId })).status, 404);
  assert.equal((await handlers(new Store(), ai).generate(send(validRequest), { courseId, lessonId: "../x" })).status, 404);
  const locked = new Store();
  locked.editable = false;
  assert.equal((await handlers(locked, ai).generate(send(validRequest), address)).status, 409);
  assert.equal((await handlers(new Store(), ai).generate(send({ ...validRequest, sourceLessonIds: [pdfLessonId] }), address)).status, 422);
  assert.equal((await handlers(new Store(), null).generate(send(validRequest), address)).status, 503);
  assert.equal((await handlers(new Store(), ai, "COACH", generationStore(false)).generate(send(validRequest), address)).status, 403);
  assert.equal(ai.inputs.length, 0);

  assert.equal((await handlers(new Store(), generator({ instructions: "x", criteria: [] })).generate(send(validRequest), address)).status, 502);
  assert.equal((await handlers(new Store(), generator(new AiGeneratorError("refused"))).generate(send(validRequest), address)).status, 422);
});

test("saving a task stores instructions and criteria and applies the teacher's own draft", async () => {
  const store = new Store();
  const body = { instructions: "Leg uit wat een cel is.", criteria: ["Noemt de kern."], aiGenerationId: generationId };
  assert.equal((await handlers(store, null).save(send(body, "PUT"), address)).status, 200);
  assert.deepEqual(store.saved, [{ task: { instructions: body.instructions, criteria: body.criteria }, generationId }]);
  assert.equal((await handlers(store, null).save(send({ ...body, aiGenerationId: crypto.randomUUID() }, "PUT"), address)).status, 404);
  assert.equal((await handlers(store, null).save(send({ ...body, instructions: "" }, "PUT"), address)).status, 400);
  assert.equal((await handlers(store, null, "MEMBER").save(send(body, "PUT"), address)).status, 403);
  const locked = new Store();
  locked.editable = false;
  const lockedResponse = await handlers(locked, null).save(send(body, "PUT"), address);
  assert.equal(lockedResponse.status, 409);
  assert.deepEqual(await lockedResponse.json(), { error: "published_course_structure_locked" });
});
