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
  AI_COURSE_MAX_PDF_BYTES,
  buildAiCourseInput,
  createAiCourseHandlers,
  parseAiCourseRequest,
  storedAiCourse,
  validateAiCourse,
  type AiCourseStore,
  type CreateCourseResult,
} from "../src/lib/ai-course-core.ts";
import type { TenantContext } from "../src/lib/tenant-context-core.ts";

const organizationId = "dc14fd7e-dd80-4c69-8b61-b1816c6627c6";
const userId = "5aa6d920-65d1-4d2e-97c0-7b236f40d8ef";
const generationId = "11111111-1111-4111-8111-111111111111";
const courseId = "2efc943b-32ac-4af9-8db7-8d5bfa9cc6aa";
const pdf = Buffer.from("%PDF-1.4 test").toString("base64");

const validRequest = {
  topic: "  De   waterkringloop ",
  audience: "Leerjaar 2",
  goals: "Leerlingen kunnen verdamping uitleggen.\nLeerlingen kennen neerslag.",
  moduleCount: 2,
  lessonsPerModule: 2,
  language: "nl",
};

const lesson = (title: string) => ({ title, text: `Uitleg over ${title}.\n\n- Voorbeeld\n- Samenvatting` });
const goodOutput = {
  title: "De waterkringloop",
  description: "Hoe water rondgaat op aarde.",
  modules: [
    { title: "Verdamping", description: "Water wordt damp.", lessons: [lesson("Wat is verdamping"), lesson("Zon en warmte")] },
    { title: "Neerslag", description: "", lessons: [lesson("Wolken")] },
  ],
};

test("AI course requests are bounded and carry only the teacher's options", () => {
  const parsed = parseAiCourseRequest(validRequest)!;
  assert.equal(parsed.topic, "De waterkringloop");
  assert.equal(parsed.goals, validRequest.goals);
  assert.equal(parsed.document, null);
  assert.equal(parseAiCourseRequest({ ...validRequest, audience: "  " })?.audience, null);
  assert.equal(parseAiCourseRequest({ ...validRequest, topic: "x" }), null);
  assert.equal(parseAiCourseRequest({ ...validRequest, topic: "x".repeat(201) }), null);
  assert.equal(parseAiCourseRequest({ ...validRequest, moduleCount: 0 }), null);
  assert.equal(parseAiCourseRequest({ ...validRequest, moduleCount: 7 }), null);
  assert.equal(parseAiCourseRequest({ ...validRequest, lessonsPerModule: 5 }), null);
  assert.equal(parseAiCourseRequest({ ...validRequest, language: "en" }), null);
  assert.equal(parseAiCourseRequest({ ...validRequest, learners: ["Ayşe"] }), null);

  const withPdf = parseAiCourseRequest({ ...validRequest, document: { name: "water.pdf", data: pdf } });
  assert.equal(Buffer.from(withPdf!.document!.bytes).toString("ascii", 0, 5), "%PDF-");
  assert.equal(parseAiCourseRequest({ ...validRequest, document: { name: "a.docx", data: Buffer.from("PK..").toString("base64") } }), null);
  assert.equal(parseAiCourseRequest({ ...validRequest, document: { name: "a.pdf", data: "not base64!" } }), null);
  const tooLarge = Buffer.alloc(AI_COURSE_MAX_PDF_BYTES + 1);
  tooLarge.write("%PDF-");
  assert.equal(parseAiCourseRequest({ ...validRequest, document: { name: "a.pdf", data: tooLarge.toString("base64") } }), null);
});

test("the course prompt asks for the chosen structure and sends a pdf as a document", () => {
  const input = buildAiCourseInput(parseAiCourseRequest({ ...validRequest, language: "tr", document: { name: "water.pdf", data: pdf } })!);
  assert.match(input.prompt, /in het Turks met precies 2 module\(s\) en 2 les\(sen\) per module/);
  assert.match(input.prompt, /<onderwerp>\nDe waterkringloop\n<\/onderwerp>/);
  assert.match(input.prompt, /<doelgroep>\nLeerjaar 2\n<\/doelgroep>/);
  assert.match(input.prompt, /Bijgevoegd document: water\.pdf/);
  assert.deepEqual(input.documents?.map(({ title, mediaType }) => [title, mediaType]), [["water.pdf", "application/pdf"]]);
  const plain = buildAiCourseInput(parseAiCourseRequest({ ...validRequest, audience: null, goals: null })!);
  assert.doesNotMatch(plain.prompt, /doelgroep|leerdoelen|document/i);
  assert.equal(plain.documents, undefined);
});

test("generated outlines follow the course, module and lesson limits", () => {
  const outline = validateAiCourse(goodOutput, validRequest)!;
  assert.equal(outline.modules.length, 2);
  assert.equal(outline.modules[1]!.description, null);
  assert.equal(outline.modules[0]!.lessons[0]!.text, "Uitleg over Wat is verdamping.\n\n- Voorbeeld\n- Samenvatting");
  assert.deepEqual(storedAiCourse(outline), outline);
  assert.equal(validateAiCourse({ ...goodOutput, modules: [] }, validRequest), null);
  assert.equal(validateAiCourse({ ...goodOutput, modules: [...goodOutput.modules, goodOutput.modules[0]] }, validRequest), null);
  assert.equal(validateAiCourse({ ...goodOutput, title: "x".repeat(161) }, validRequest), null);
  const tooManyLessons = { ...goodOutput.modules[0]!, lessons: [lesson("a1"), lesson("b2"), lesson("c3")] };
  assert.equal(validateAiCourse({ ...goodOutput, modules: [tooManyLessons] }, validRequest), null);
  assert.equal(validateAiCourse({ ...goodOutput, modules: [{ ...goodOutput.modules[0]!, lessons: [{ title: "Leeg", text: " " }] }] }, validRequest), null);
  assert.equal(validateAiCourse({ ...goodOutput, extra: 1 }, validRequest), null);
});

class Store implements AiCourseStore {
  created: string[] = [];
  async createFromGeneration(org: string, user: string, id: string): Promise<CreateCourseResult> {
    if (org !== organizationId || user !== userId || id !== generationId || this.created.length) return { kind: "not_found" };
    this.created.push(id);
    return { kind: "created", courseId };
  }
}

function generationStore(enabled = true): AiGenerationStore & { completions: unknown[]; requests: unknown[] } {
  return {
    completions: [],
    requests: [],
    async getSettings() { return { enabled, monthlyBudgetCents: 1_000, dailyLimitPerMember: 20, model: null }; },
    async saveSettings(_org, settings) { return settings; },
    async usage() { return { monthCostMicroUsd: 0, monthGenerations: 0 }; },
    async reserve(_org, reservation) {
      this.requests.push(reservation);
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
      return { model: defaultAiModel, output, inputTokens: 1_000, outputTokens: 12_000 };
    },
  };
}

function handlers(store: Store, ai: AiGenerator | null, role: TenantContext["role"] = "COACH", generations = generationStore()) {
  const tenant = async (): Promise<TenantContext> => ({ userId, organizationId, role });
  const requirePermission = async (_org: string, permission: OrganizationPermission) => {
    if (permission === "MANAGE_COURSES" && role === "MEMBER") throw new AuthorizationError("forbidden");
  };
  return createAiCourseHandlers({
    requireTenantContext: tenant,
    requirePermission,
    getCourseStore: async () => store,
    generation: { requireTenantContext: tenant, requirePermission, getStore: async () => generations, getGenerator: () => ai },
    isTrustedRequest: () => true,
    readBody: (request) => request.json(),
  });
}

const post = (body: unknown) => new Request("https://lms.test/ai", { method: "POST", body: JSON.stringify(body) });

test("a teacher gets a validated course outline; the log keeps no document", async () => {
  const ai = generator(goodOutput);
  const generations = generationStore();
  const response = await handlers(new Store(), ai, "COACH", generations)
    .generate(post({ ...validRequest, document: { name: "water.pdf", data: pdf } }));
  assert.equal(response.status, 200);
  const body = await response.json() as { generationId: string; course: { title: string } };
  assert.equal(body.generationId, generationId);
  assert.equal(body.course.title, "De waterkringloop");
  const reservation = generations.requests[0] as { kind: string; request: Record<string, unknown> };
  assert.equal(reservation.kind, "COURSE");
  assert.equal(reservation.request.documentName, "water.pdf");
  assert.equal("document" in reservation.request, false);
  assert.equal(ai.inputs[0]!.documents?.length, 1);
});

test("AI course requests are refused safely", async () => {
  const ai = generator(goodOutput);
  assert.equal((await handlers(new Store(), ai, "MEMBER").generate(post(validRequest))).status, 403);
  assert.equal((await handlers(new Store(), ai).generate(post({ ...validRequest, moduleCount: 9 }))).status, 400);
  assert.equal((await handlers(new Store(), null).generate(post(validRequest))).status, 503);
  assert.equal((await handlers(new Store(), ai, "COACH", generationStore(false)).generate(post(validRequest))).status, 403);
  assert.equal(ai.inputs.length, 0);
  assert.equal((await handlers(new Store(), generator({ ...goodOutput, modules: [] })).generate(post(validRequest))).status, 502);
  assert.equal((await handlers(new Store(), generator(new AiGeneratorError("refused"))).generate(post(validRequest))).status, 422);
});

test("creating the course uses the teacher's own draft once", async () => {
  const store = new Store();
  const create = handlers(store, null);
  const first = await create.create(post({}), generationId);
  assert.equal(first.status, 201);
  assert.deepEqual(await first.json(), { courseId });
  assert.equal((await create.create(post({}), generationId)).status, 404);
  assert.equal((await create.create(post({}), "nope")).status, 404);
  assert.equal((await handlers(new Store(), null, "MEMBER").create(post({}), generationId)).status, 403);
});
