import assert from "node:assert/strict";
import test from "node:test";
import { lessonHref, lessonPosition, lessonState, lessonXp, nextLessonId, type PathModule } from "../src/lib/learner-lesson-path.ts";

const modules: PathModule[] = [
  { id: "m1", title: "Een", lessons: [{ id: "a", title: "A", type: "TEXT" }, { id: "b", title: "B", type: "QUIZ" }] },
  { id: "m2", title: "Twee", lessons: [{ id: "c", title: "C", type: "TASK" }, { id: "d", title: "D", type: "VIDEO" }] },
];

test("every lesson has its own address (v1.4.11)", () => {
  assert.equal(lessonHref("k", { id: "a", type: "TEXT" }), "/learn/courses/k/lessons/a");
  assert.equal(lessonHref("k", { id: "b", type: "QUIZ" }), "/learn/courses/k/quizzes/b");
  assert.equal(lessonHref("k", { id: "c", type: "TASK" }), "/learn/courses/k/tasks/c");
});

test("position, neighbours and the next lesson run across modules (v1.4.11)", () => {
  const third = lessonPosition(modules, "c")!;
  assert.equal(third.number, 3);
  assert.equal(third.total, 4);
  assert.equal(third.previous?.id, "b");
  assert.equal(third.next?.id, "d");
  assert.equal(third.lesson.moduleTitle, "Twee");
  assert.equal(lessonPosition(modules, "a")!.previous, null);
  assert.equal(lessonPosition(modules, "d")!.next, null);
  assert.equal(lessonPosition(modules, "x"), null);
  assert.equal(nextLessonId(modules, new Set(["a", "b"])), "c");
  assert.equal(nextLessonId(modules, new Set(["a", "b", "c", "d"])), null);
});

test("a lesson is done, waiting for the teacher, now or still to do (v1.4.11)", () => {
  const progress = { completed: new Set(["a"]), waiting: new Set(["c"]), next: "b" };
  assert.equal(lessonState("a", progress), "done");
  assert.equal(lessonState("b", progress), "now");
  assert.equal(lessonState("c", progress), "waiting");
  assert.equal(lessonState("d", progress), "todo");
  assert.equal(lessonXp("TEXT"), 10);
  assert.equal(lessonXp("TASK"), 20);
  assert.equal(lessonXp("QUIZ"), undefined);
});
