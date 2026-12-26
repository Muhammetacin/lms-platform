# Lessons

**Status: in use. The model, the Lesson Builder API, publication checks and the learner screens are complete; every lesson has its own learner page since v1.4.11.**

## Hierarchy and ownership

The hierarchy is `Organization → Course → CourseModule → Lesson`. A Lesson belongs to exactly one `CourseModule` through required `moduleId`; its Course is derived through that Module. Lesson has no separate `courseId`. It is tenant-owned through required `organizationId`, with a direct Organization relation and a composite cascading Module relation.

PostgreSQL enforces `(moduleId, organizationId) → CourseModule(id, organizationId)`. A Lesson cannot refer to a Module from another Organization, even through a direct database write. `Lesson(id, organizationId)` remains a candidate key for future tenant-owned child records.

## Model and content

| Field | Database behavior |
| --- | --- |
| `id` | UUID primary key; Prisma generates a UUID |
| `organizationId` | Required UUID; direct cascading FK to `Organization.id` |
| `moduleId` | Required UUID; composite cascading FK to `CourseModule(id, organizationId)` |
| `title` | Required text; duplicates allowed |
| `type` | Required `LessonType`; no database default |
| `position` | Positive integer, unique within a Module; Builder writes maintain `1..N` |
| `textContent` | Nullable PostgreSQL `TEXT`; used only by `TEXT` Lessons |
| `contentUrl` | Nullable PostgreSQL `TEXT`; used only by `VIDEO`, `PDF`, `IMAGE`, and `LINK` Lessons |
| `createdAt`, `updatedAt` | Required timestamps; position-only changes preserve both |

The stable `Lesson_type_content_consistency_check` constraint allows draft content to be null while preventing content fields that do not match `type`. `TEXT` forbids a URL, `VIDEO`/`PDF`/`IMAGE`/`LINK` forbid text, and `QUIZ` stores questions in the separate Quiz relation.

`LessonType` contains `TEXT`, `VIDEO`, `PDF`, `IMAGE`, `LINK`, `QUIZ`, and `TASK` (a practical task that the teacher reviews, see [ADR-119](decisions/ADR-119-course-tasks.md)). Create requires an explicit exact enum value and accepts no initial content. A type change clears both content fields in the same Course-locked transaction. A `QUIZ` lesson with learner attempts refuses a type change with `409 quiz_has_attempts`. A same-type update preserves existing content.

`TEXT` is source text, not trusted HTML. The API preserves surrounding formatting whitespace, normalizes CRLF/CR to LF, turns blank text into `null`, allows ordinary tabs and newlines, rejects other controls and unpaired surrogates, and limits content to 100,000 Unicode code points. Future rendering must escape it safely; that rendering belongs to LMS-024.

`VIDEO`, `PDF`, `IMAGE`, and `LINK` support an absolute HTTPS URL, limited to 2,048 characters, with a hostname and without URL credentials. Blank values become `null`. The server does not fetch remote URLs.

LMS-124 also allows one private file per image, video or PDF/Word lesson. Images accept JPEG, PNG or WebP up to 5 MiB and require alternative text. Video accepts MP4 or WebM up to 20 MiB, but **uploading a video is switched off during the pilot** (v1.5.3, `VIDEO_UPLOAD_ENABLED`): teachers paste a link, and videos uploaded earlier keep working. Documents accept PDF, DOC or DOCX up to 10 MiB. Files are stored in PostgreSQL and are served through the existing organization, course and learner-access checks. Media requests support byte ranges. Word files are served as downloads, and PDFs open in a dialog drawn by pdf.js (`src/components/pdf-viewer.tsx`; its worker, fonts and decoders are copied to `public/pdfjs` before dev and build). `PATCH` with `{ "downloadable": boolean }` decides whether learners may download a PDF.

Uploading a file replaces the existing source. Saving an external HTTPS source replaces the upload. Both changes require a draft course, and deleting the lesson or changing its type removes the upload.

`QUIZ` has `content: null` in the Lesson API. Configure its questions and answer key in the [Quiz Builder](../tickets/LMS-025.md). The generic Lesson content endpoint returns `409 quiz_content_not_available` for this type.

## API

All endpoints require trusted tenant context and `MANAGE_COURSES` (OWNER, ADMIN and COACH). Tenant identity comes only from `requireTenantContext()`; client tenant headers and query parameters do not select an Organization. Reads and writes use hierarchy-scoped Course, Module, and Lesson lookups. Foreign and malformed resources use the same safe 404 code as missing resources at that hierarchy level. All success and error responses set `Cache-Control: no-store`.

| Method | Route | Behavior |
| --- | --- | --- |
| GET | `/api/organizations/courses/:courseId/modules/:moduleId/lessons` | Ordered Lesson summaries without content |
| POST | same | Create a DRAFT Lesson at the end; exact body `{ title, type }`; returns `201` |
| GET | `.../lessons/:lessonId` | Scoped detail with type-specific `content` |
| PATCH | `.../lessons/:lessonId` | Update `title` and/or `type`; `moduleId` and `position` are immutable |
| DELETE | `.../lessons/:lessonId` | Delete and compact positions atomically |
| POST | `.../lessons/:lessonId/move` | Move within the same Module using `{ position }` |
| PUT | `.../lessons/:lessonId/content` | Replace the current type's content using `{ text }` or `{ url }` |

Create, metadata, move, and content bodies are strict allowlists. Parent IDs, tenant IDs, generated fields, `position` on create, and unknown properties are rejected. Lesson titles trim to 2–160 Unicode code points; duplicate titles are valid.

The list exposes only `id`, `title`, `type`, `position`, `createdAt`, and `updatedAt`. Detail exposes those fields plus `content: { text }`, `content: { url }`, or `content: null` for Quiz. Raw `textContent` and `contentUrl`, tenant IDs, and parent IDs are never returned.

## Ordering, locking, and lifecycle

Lesson positions are one-based, unique within a Module, and contiguous after Builder mutations. Create allocates `MAX(position) + 1` under the Course lock. Move validates `1..N`, parks the moving row at an unused positive sentinel, shifts intervening rows in a collision-safe direction, then assigns its final position. Delete and gap compaction are atomic. IDs remain stable; SQL position-only updates leave `updatedAt` unchanged.

Every mutation first locks the tenant-scoped parent Course with `SELECT "status" FROM "Course" WHERE "id" = ? AND "organizationId" = ? FOR UPDATE`. The lock remains held throughout the transaction. This is the same serialization boundary as LMS-020 CourseModule mutations and LMS-023 publishing. Concurrent Lesson creates, moves, deletes, Module changes, and publishing serialize on that row. A malformed or foreign Module is checked only after the Course scope is established.

Published Courses remain readable through Lesson list and detail. Titles and the content of a TEXT lesson (not empty) can still be corrected. Create, type change, other content updates, move, and delete return `409 published_course_structure_locked`. Publishing requires at least one Module and Lesson per Module, contiguous ordering, valid non-blank TEXT or HTTPS URL content, and saved questions for each QUIZ lesson. Draft Lessons may have empty content.

## Cascades and regression coverage

Deleting a Lesson's Module deletes its Lessons. Deleting a Course cascades through its Modules to its Lessons. Deleting an Organization removes its owned Lessons through the direct Organization FK. The LMS-021 model integrity test remains in CI.

`tests/lesson-builder.test.ts` covers validation and safe response mappings. `tests/lesson-builder-postgres.test.ts` uses production Builder handlers and Prisma store against PostgreSQL to cover tenant/role behavior, CRUD/content, the type/content CHECK, ordering, rollback, concurrent mutations, published races, Module delete interaction, and cascades. CI runs both suites plus the LMS-021 model regression.

LMS-022 adds no learner page, preview, rich editor, publish endpoint, Quiz model, storage bucket, upload flow, asset proxy, or audit subsystem. LMS-024 owns safe content rendering and preview; LMS-023 owns publishing and completeness validation.

LMS-024 renders TEXT Lesson source as escaped React text with preserved line breaks. VIDEO/PDF/IMAGE/LINK use an explicit resource link when `parseLessonUrl()` accepts the HTTPS value. Uploaded media uses the same display in the preview and Learner Portal. The preview shows quiz configuration status. Assigned learners open the quiz in the Learner Portal. See [Course Preview](course-preview.md).

## Course Builder UI (LMS-086)

The protected `/admin/courses/:courseId` page edits Lessons inside their existing Modules. DRAFT Lessons can be created with one of the exact `LessonType` values; title and type edits use `PATCH`, content uses the existing `PUT .../:lessonId/content`, and deletion and ordering use the existing `DELETE` and `POST .../:lessonId/move` routes. Move up/down buttons send the backend position, and server data is refreshed after each successful mutation.

TEXT uses a formatting editor (Tiptap, `src/components/lesson-rich-text-editor.tsx`, loaded only while editing). It saves `{ "richText": … }`; the server rebuilds the document from a fixed list of nodes and marks (`src/lib/lesson-rich-text.ts`), stores it in `Lesson.richContent` and derives `textContent` from it, so AI, export and publishing keep reading plain text. Saving `{ "text": … }` clears the formatting. Images live in `LessonImage`: `POST /api/courses/{courseId}/lesson-images/{lessonId}` (draft only, 2 MB, 30 per lesson) and `GET …/{imageId}` with the access of the lesson; saving deletes images the text no longer uses. TASK keeps the plain-text editor, with the backend's 100,000 Unicode code-point limit. URL lesson types use HTTPS-only inputs, limited to 2,048 code points with no credentials. Published summaries show a parsed hostname and an explicit safe external link. Type changes that clear configured content require confirmation. QUIZ lessons link to the authoring form or the published read-only view.

Published Lessons remain visible with their type, content status, and safe summaries, while all structural controls are removed; titles and TEXT content stay editable (v2.0.21). LMS-023 still decides whether the Course can be published and returns the machine-readable issue codes rendered by the Builder. No Lesson model or API changes are introduced by LMS-086.
