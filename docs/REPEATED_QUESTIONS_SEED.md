# Repeated-question seed pipeline

This pipeline reads past-question PDFs, extracts numbered questions, and groups questions that repeat for the same course. The result is a version-1 JSON file. Importing that file creates **pending** rows in `repeated_question_groups` for the admin review queue. It does not publish anything to students.

Storage layout:

```text
papers/<courseKey>/<timestamp>_<original-name>.pdf
```

`<courseKey>` is the lowercase course code or course id, for example `papers/ite106/1720000000000_ITE_106_exam.pdf`.

## Run it

```bash
npm run seed:repeated-questions -- --sample --dry-run
npm run test:repeated-questions
```

`--dry-run` is the default. It writes:

- `data/repeated-questions/seed.json`
- `data/repeated-questions/summary.json`
- `data/repeated-questions/report.csv`

```bash
# Read Firestore + Storage with the admin SDK, then write the JSON report only.
npm run seed:repeated-questions -- --dry-run

# Same read, but the papers are world-readable, so a service account is optional.
npm run seed:repeated-questions -- --public-read --dry-run

# Validate a JSON file you already generated and refresh the report.
npm run seed:repeated-questions -- --input path/to/seed.json --dry-run

# Upsert that file into the admin review queue. Requires admin credentials.
npm run seed:repeated-questions -- --input path/to/seed.json --write
```

Other flags: `--catalog catalog.json --pdf-dir ./pdfs`, `--limit 20`, `--no-ocr`, `--out data/repeated-questions`.

## Credentials

The script loads `.env.local` without overriding variables that are already set. Writes use the same admin variables as `lib/firebaseAdmin.ts`:

- `FB_SA_PROJECT_ID`
- `FB_SA_CLIENT_EMAIL`
- `FB_SA_PRIVATE_KEY`
- `FIREBASE_STORAGE_BUCKET` or `VITE_FIREBASE_STORAGE_BUCKET`

Alternatively set `FIREBASE_SERVICE_ACCOUNT_JSON` to the full service-account JSON (one line) or to a path to that file. The script copies `project_id`, `client_email`, and `private_key` into the `FB_SA_*` variables when those are empty. Do not commit that JSON.

`--public-read` uses `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_PROJECT_ID`, and the storage bucket. It can build the seed file. Only `--write` needs the service account.

OCR uses `pdftotext` when it is installed, and `pdftoppm` plus `tesseract` when the PDF has no usable text layer. On Debian/Ubuntu: `sudo apt-get install poppler-utils tesseract-ocr`.

## What `--write` does

For each group it plans one Firestore document in `repeated_question_groups`:

- New groups are created with `status: "pending"` and `source: "seed"`.
- Running again updates that same pending document instead of inserting a duplicate.
- A document already `published`, `approved`, or `rejected` is left alone.
- A pending document whose text an admin edited (its `canonicalText` no longer matches `seedCanonicalText`) is left alone.
- Documents whose `source` is `ai` or `manual` are not overwritten.
- Course summaries are not written. Students see a course only after an admin publishes the group from Repeated Questions → Review queue, which refreshes `repeated_question_course_summaries`.

## How a paper is identified

1. Skip papers whose `status` is `draft`.
2. Read the storage path from the object name or from the `pdfUrl`. The folder after `papers/` is the course key.
3. Find the course in the `courses` collection:
   - exact `courseId` on the paper
   - case-insensitive course id
   - course code with spaces and punctuation removed (`ITE 106` and `ite106` match)
   - if several courses share that code, prefer one whose `departmentId` or `departmentIds` contains the paper's department
   - if several still match, prefer the course whose id equals the course key (`ite202` over `curr_ite202_200l_second`)
4. Department id is the paper's `departmentId`, otherwise the course's `departmentId`. `departmentIds` is the union of the paper and course lists. These ids are Firestore `departments` document ids (`industrial_tech`), which is what a student's profile stores.
5. Level is the course's `level`, normalized to `100L`, `200L`, `300L`, `400L`, or `500L`. The course-code number is not used as the level. If the course has no level, the script looks for `200 LEVEL` or `YEAR 2` in the paper text.
6. Semester is the paper's `semester`, then the course's, then `1ST SEMESTER` / `2ND SEMESTER` in the text. Stored values are `First` or `Second`.
7. Academic year is `academicYear` or `year` on the paper (`2024/2025`). `academicYearKey` is `2024-2025`.
8. Exam type is the paper's `type` (`Exam`).

Questions are numbered items such as `1.`, `2(a)`, or `Question 3`. Subparts stay inside the parent question. Repeats are compared only inside one course, and only across different papers. Matching is normalized and fuzzy: identical wording is `exact`; a reworded question with the same demand is `near`.

## Seed JSON shape (version 1)

This is the file `--input` accepts and `--dry-run` writes. A worked example from the sample fixtures is `scripts/fixtures/repeated-questions/sample-seed.example.json`.

```json
{
  "version": 1,
  "generatedAt": "2026-11-07T18:00:00.000Z",
  "groups": [],
  "failures": [],
  "summary": {}
}
```

`version` must be `1`. `groups` is required. `failures` and `summary` may be omitted on input.

### Group

Each group becomes one `repeated_question_groups` document. `status` in the file is ignored on write and forced to `pending`.

| Field | Type | Required on input | Meaning |
|---|---|---|---|
| `id` | string | no | Document id. If omitted, the script builds `seed_<courseId>_<24 hex chars>`. Reuse the same id to update. |
| `seedKey` | string | no | Same as `id`. |
| `courseId` | string | yes | `courses` document id. For this bucket that is the lowercase path key, e.g. `ite106`. |
| `courseCode` | string | yes | Display code, e.g. `ITE 106`. |
| `courseTitle` | string | no | Course title from `courses.title`. |
| `departmentId` | string or null | strongly recommended | `departments` document id, e.g. `industrial_tech`. Students only see a published group tagged with their department. |
| `departmentIds` | string[] | no | Defaults to `[departmentId]`. Include every department that should see a shared course. |
| `level` | string or null | no | `100L`–`500L`. |
| `option` | string or null | no | Course option, or null. |
| `classification` | `"exact"` or `"near"` | yes | Exact wording versus a near rewording. |
| `status` | `"pending"` | ignored on write | Always stored as `pending`. |
| `canonicalText` | string | yes | The question students will read. At least 12 characters, so a short prompt such as "Define fecundity." is kept. |
| `seedCanonicalText` | string | no | Copy of `canonicalText` at seed time. An admin edit is detected when these differ. |
| `appearanceCount` | number | no | Set from `appearances.length`. |
| `years` | string[] | no | Academic years such as `2024/2025`. Filled from appearances when omitted. |
| `semesters` | string[] | no | `First` and/or `Second`. |
| `examTypes` | string[] | no | Paper types such as `Exam`. |
| `appearances` | array | yes | At least two entries, from at least two different `paperId`s. |
| `confidence` | number | no | 0 to 1. |
| `source` | `"seed"` | ignored on write | Always stored as `seed`. |
| `sourceFilePaths` | string[] | no | Storage paths. Filled from appearances when omitted. |
| `publishedAt` | null | ignored | Always stored as null. |

### Appearance

| Field | Type | Required | Meaning |
|---|---|---|---|
| `paperId` | string | yes | `papers` document id, or a stable id you assign. |
| `paperTitle` | string | no | e.g. `ITE 106 Exam 2024/2025`. |
| `pdfUrl` | string | no | Download URL. |
| `storagePath` | string | no | `papers/ite106/1720000000000_ITE_106_exam.pdf`. |
| `pageNumber` | number or null | no | Page where the question starts. |
| `questionNumber` | string | no | `1`, `2`, … |
| `academicYear` | string | no | `2024/2025`. |
| `academicYearKey` | string | no | `2024-2025`. |
| `semester` | string | no | `First` or `Second`. |
| `examType` | string | no | `Exam`. |
| `departmentId` | string | no | Same department id as the group. |
| `departmentIds` | string[] | no | |
| `level` | string | no | `100L`–`500L`. |
| `questionText` | string | no | Wording on that paper. |
| `hasDiagram` | boolean | no | True when the question depends on a figure or drawing. |

### Failures

One object per PDF that was not turned into questions:

| Field | Type | Meaning |
|---|---|---|
| `paperId` | string | |
| `courseId` | string | |
| `courseCode` | string | |
| `departmentId` | string | |
| `storagePath` | string | |
| `pdfUrl` | string | |
| `status` | `"failed"` \| `"unreadable"` \| `"no_questions"` \| `"unmapped"` \| `"no_file"` | |
| `reason` | string | Human-readable cause. |

`unmapped` means the path or paper record did not match a course and a department. `unreadable` means OCR also found no text.

### Summary

`summary.byDepartment` is keyed by department id. Each value has `name`, `papers`, `groups`, and `levels` (level label to group count). `summary.byCourse` is an array of `{ courseId, courseCode, courseTitle, departmentId, level, groups, exact, near }`. The top-level counts are `papersSeen`, `papersExtracted`, `papersFailed`, `papersUnreadable`, `papersWithoutQuestions`, `papersUnmapped`, `questionsExtracted`, `groupCount`, `exactGroups`, and `nearGroups`.
