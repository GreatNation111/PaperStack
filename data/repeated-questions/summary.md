# PaperStack repeated-question seed dataset

Generated: 2026-11-07 19:28 WAT (Africa/Lagos)

## Read-only guarantee
Only Firebase Storage listing/download and Firestore collection reads were performed. No Firestore/Storage writes, publication, seeding, repo commits, or uploads were performed.

## Headline counts

- pdfs: **312**
- pdfBytes: **244,069,887**
- ocrPages: **739**
- mappedExamPdfs: **310**
- excludedNonExamPdfs: **2**
- uniqueExamsAfterDedupe: **279**
- duplicateUploads: **31**
- extractedCandidateQuestions: **4,877**
- pendingRepeatedGroups: **80**
- exactGroups: **17**
- nearGroups: **63**
- courseOfferingsWithGroups: **20**
- courseOfferingsWithOneExam: **209**
- courseOfferingsWithExams: **244**
- parseFailures: **0**
- unmappedExamPdfs: **0**
- metadataConflicts: **29**
- lowConfidencePdfs: **16**
- unknownSessionPdfs: **3**
- firestorePapersWithoutBucketPdf: **17**

## Output schema and import contract
`repeated_questions_seed.json` is a plain array of documents for **repeated_question_groups** (not the legacy `repeated_questions/{departmentId}.items` format). Each `id` is the deterministic document ID. The file itself does not seed anything; the existing `seedDatabase()` does not import it. An approved future importer should use these IDs, preserve pending status, and optionally replace null createdAt/updatedAt with server timestamps. Do not create student-facing summaries until publication.

`RepeatedQuestionGroup` fields: `id`, `courseId`, `courseCode`, `courseTitle`, `departmentId`, `departmentIds`, `level`, `option`, `classification`, `status`, `canonicalText`, `appearanceCount`, `years`, `semesters`, `examTypes`, `appearances`, `confidence`, `source`, `jobId`, `publishedAt`, `createdAt`, `updatedAt`. All entries have `status: pending`, `source: ai`, `publishedAt: null`. No invented answers.

Appearance fields: `paperId`, `paperTitle`, optional `pdfUrl`, `pageNumber` (one-based), `questionNumber`, `academicYear`, `academicYearKey`, `semester`, `examType`, `departmentId`, `departmentIds`, `level`, `questionText`, `hasDiagram`. Storage paths and duplicate-upload evidence are in `provenance.json` keyed by group ID; these extra diagnostic fields are deliberately outside the app schema.

## Department counts
Shared courses count once for each allowed department; these totals are not additive. Membership comes from course offerings, never course-prefix guesses.

| Department | Pending groups | Course offerings |
|---|---:|---:|
| Art Education (`art_ed`) | 27 | 2 |
| Biology Education (`biology_ed`) | 35 | 6 |
| Business Education (`business_ed`) | 50 | 9 |
| Chemistry (`chemistry`) | 33 | 4 |
| Computer Education (`computer_ed`) | 58 | 9 |
| Home economics (`home_economics`) | 36 | 6 |
| Industrial Tech Education (`industrial_tech`) | 42 | 9 |
| integrated science (`integrated_science`) | 29 | 3 |
| mathematics (`mathematics`) | 27 | 2 |
| Physics Education (`physics_ed`) | 27 | 2 |

## Level counts

| Level | Pending groups |
|---|---:|
| 100L | 28 |
| 200L | 6 |
| 300L | 12 |
| 400L | 34 |

## Course counts

| Course | Level | Allowed departments | Groups |
|---|---|---|---:|
| ACC 351 (`acc351`) | 300L | business_ed | 1 |
| BIO 351 (`bio351`) | 300L | biology_ed, integrated_science | 2 |
| CHM 321 (`chm321`) | 300L | chemistry | 4 |
| CHM 431 (`chm431`) | 400L | chemistry | 2 |
| COS 101 (`cos101`) | 100L | art_ed, biology_ed, business_ed, chemistry, computer_ed, home_economics, industrial_tech, integrated_science, mathematics, physics_ed | 24 |
| CRE 423 (`cre423`) | 400L | business_ed, computer_ed | 12 |
| CRE 427 (`cre427`) | 400L | computer_ed | 5 |
| CRE 431 (`cre431`) | 400L | computer_ed | 5 |
| GSP 111 (`gsp111`) | 100L | art_ed, biology_ed, business_ed, chemistry, computer_ed, home_economics, industrial_tech, integrated_science, mathematics, physics_ed | 3 |
| ITE 303 (`ite303`) | 300L | industrial_tech | 1 |
| ITE 403 (`ite403`) | 400L | industrial_tech | 1 |
| ITE 407 (`ite407`) | 400L | industrial_tech | 4 |
| MCB 201 (`mcb201`) | 200L | biology_ed | 2 |
| MKT 201 (`mkt201`) | 200L | business_ed | 1 |
| VTE 101 (`vte101`) | 100L | business_ed, computer_ed, home_economics, industrial_tech | 1 |
| VTE 201 (`vte201`) | 200L | business_ed, computer_ed, home_economics, industrial_tech | 3 |
| VTE 301 (`vte301`) | 300L | business_ed, computer_ed, home_economics, industrial_tech | 4 |
| VTE 401 (`vte401`) | 400L | business_ed, computer_ed, home_economics, industrial_tech | 1 |
| ZEB 411 (`zeb411`) | 400L | biology_ed | 1 |
| ZEB 441 (`zeb441--biology_ed--400l--first`) | 400L | biology_ed | 3 |

## Method and important review judgments
- Downloaded all 312 PDFs (including orphaned uploads); native pdftotext and portable Tesseract.js OCR were run on every PDF, covering all 739 pages. System apt repositories were unavailable; packaged portable OCR succeeded. Clean digital/reconstructed text was preferred for trustworthy mathematical glyphs; other pages use OCR. Every mapped exam yielded numbered candidate questions.
- Removed headers/instructions and split numbered questions/subquestions where reliable. Roman-list context is generally preserved. Tables, chemical formula subscripts, diagrams, and OCR typography still require checking against source PDFs; `hasDiagram` is a text-based hint, not visual detection. The extracted-question count includes unreviewed candidates, not individually human-verified questions.
- Conservative repeat clustering compares only the same course code, department offering set, and level. Normalized text/fuzzy matching finds close wording; 14 extra groups were reviewed for substantive semantic recurrence. Broad topic-only matches were not accepted. This is a conservative review dataset, not a guarantee of exhaustive paraphrase recall. Similarity/confidence values are heuristics, not calibrated probabilities.
- De-duplication uses content hashes, course/session/semester/exam type identities, and substantial overlapping question coverage for partial/reconstructed/undated scans. Multiple nominally distinct exams with the same identity may be collapsed conservatively. Duplicate scans never inflate appearanceCount. See `duplicate_uploads.json`; all retained groups have two distinct exam sources.
- Exam-printed academic sessions/semesters override default-filled upload metadata when legible. Registry course level is preserved unless the printed level resolves to one exact existing offering. Unresolved contradictions remain flagged in `metadata_conflicts.json`, not silently “fixed”; all affected groups must be checked before publication.
- Existing `home_economics_ed` and `integrated_science_ed` course aliases were canonicalized to registered `home_economics` and `integrated_science`. Some shared courses legitimately span all departments. Department/level consistency was asserted for every group and appearance.
- EDU 211 has a printed 100L older offering and a 200L newer offering. Despite repeated text, these were kept separate and NOT seeded as cross-level repeats. See `cross_level_offerings.json`; this conservative choice prevents level leakage and should be reviewed if curriculum migration makes these equivalent.
- Verified mislabeled legacy paths were resolved: a ZEB 331 Entomology exam under `papers/zeb311` maps to the actual 400L ZEB 331 offering; ITE 422 Building Construction under `papers/ite442` maps to the actual ITE 422 offering; the deleted combined ZEB 403/404 legacy ID maps to the existing Systematic Zoology ZEB 404 offering, not the unrelated Small Animal Production offering. Other legacy-ID changes are recorded in `mapping_issues.json`.
- Orphaned uploads can have synthetic `storage_<hash>` paperIds. A seeded group may therefore reference a source without a Firestore paper document; use provenance/storagePath for review. Existing authorized PDF URLs are retained where present; no new public links/tokens were created.
- Fourteen semantic-reviewed groups sometimes repeat a specific subpart of a larger compound question. Full original appearance text is retained; `semantic_review.json` explains changed counts/additional tasks. Four incomplete/context-dependent or context-only fragments were rejected in `rejected_fragments.json`.
- Two unrelated uploads (a CV and an iPRICE document) were excluded. Their contents are not in the seed. All 310 exam PDFs mapped; zero download/OCR/numbered-question parse failures.
- 17 Firestore paper documents do not reference PDFs present in this bucket inventory (including placeholder/missing/non-bucket URLs). They were not treated as additional retrieved sources. See `papers_without_bucket_pdf.json`.

## Courses with only one distinct exam
No cross-paper recurrence can be established for these course offerings. Full machine-readable list: `courses_with_one_exam.json`.

| Course | Offering ID | Level | Departments | Session |
|---|---|---|---|---|
| ACC 101 | `acc101` | 100L | business_ed | 2025/2026 |
| ACC 202 | `curr_acc202_200l_second` | 200L | business_ed | 2024/2025 |
| ACC 311 | `acc311` | 400L | business_ed | 2025/2026 |
| ACC 421 | `acc421` | 400L | business_ed | 2025/2026 |
| BED 111 | `bed111` | 100L | business_ed | 2025/2026 |
| BED 124 | `curr_bed124_100l_second` | 100L | business_ed | 2024/2025 |
| BED 130 | `curr_bed130_100l_second` | 100L | business_ed | 2024/2025 |
| BED 203 | `curr_bed203_200l_second` | 200L | business_ed | 2024/2025 |
| BED 212 | `curr_bed212_200l_second` | 200L | business_ed | 2024/2025 |
| BED 223 | `bed223` | 200L | biology_ed, business_ed | 2024/2025 |
| BED 226 | `curr_bed_226` | 200L | business_ed | 2024/2025 |
| BED 304 | `curr_bed304_300l_second` | 300L | business_ed | 2024/2025 |
| BED 311 | `bed311` | 300L | business_ed | 2025/2026 |
| BED 313 | `bed313` | 300L | business_ed | 2025/2026 |
| BED 315 | `bed315` | 300L | business_ed | 2024/2025 |
| BED 322 | `curr_bed322_300l_second` | 300L | business_ed | 2024/2025 |
| BED 331 | `bed331` | 300L | business_ed | 2025/2026 |
| BED 334 | `curr_bed334_300l_second` | 200L | business_ed | 2024/2025 |
| BED 422 | `bed422` | 400L | business_ed | 2025/2026 |
| BIO 151 | `bio151` | 100L | biology_ed, home_economics, integrated_science | 2025/2026 |
| BIO 361 | `bio361` | 300L | biology_ed | 2024/2025 |
| BOT 231 | `bot231` | 300L | biology_ed | 2024/2025 |
| CHM 201 | `chm201` | 200L | chemistry, integrated_science | 2025/2026 |
| CHM 211 | `chm211` | 200L | chemistry | 2025/2026 |
| CHM 302 | `curr_chm302_300l_second` | 300L | chemistry | 2024/2025 |
| CHM 312 | `curr_chm312_300l_second` | 300L | chemistry | 2024/2025 |
| CHM 324 | `curr_chm324_400l_second` | 300L | chemistry | 2024/2025 |
| CHM 351 | `chm351` | 300L | chemistry | 2024/2025 |
| CHM 352 | `chm352` | 300L | chemistry | 2025/2026 |
| CHM 401 | `chm401` | 400L | chemistry | 2025/2026 |
| CHM 402 | `curr_chm402_400l_second` | 400L | chemistry | 2024/2025 |
| CHM 412 | `curr_chm412_400l_second` | 400L | chemistry | 2024/2025 |
| CHM 421 | `chm421` | 400L | chemistry | 2025/2026 |
| CHM 422 | `curr_chm422_400l_second` | 400L | chemistry | 2024/2025 |
| COE 121 | `coe121` | 100L | business_ed, computer_ed | 2025/2026 |
| COE 323 | `coe323` | 300L | business_ed | 2025/2026 |
| COE 323 | `coe451` | 300L | business_ed, computer_ed | 2025/2026 |
| COS 102 | `cos102` | 100L | business_ed, computer_ed | 2024/2025 |
| COS 232 | `cos232` | 100L | computer_ed | 2024/2025 |
| COS 301 | `cos301` | 200L | computer_ed | 2025/2026 |
| COS 304 | `cos304` | 200L | art_ed, biology_ed, business_ed, chemistry, computer_ed, home_economics, industrial_tech, integrated_science, mathematics | 2024/2025 |
| COS 311 | `cos311` | 300L | computer_ed | 2025/2026 |
| COS 331 | `cos331` | 300L | computer_ed | 2024/2025 |
| COS 332 | `cos332` | 100L | computer_ed | 2024/2025 |
| COS 372 | `cos372` | 300L | computer_ed | 2024/2025 |
| COS 403 | `cos403` | 400L | computer_ed | 2024/2025 |
| COS 429 | `cos429` | 400L | computer_ed | 2025/2026 |
| COS 451 | `cos451` | 300L | computer_ed | 2024/2025 |
| CRE 121 | `cre121` | 100L | computer_ed | 2024/2025 |
| CRE 123 | `cre123` | 100L | computer_ed | 2024/2025 |
| CRE 124 | `cre124` | 100L | computer_ed | 2025/2026 |
| CRE 132 | `cre132` | 100L | computer_ed | 2024/2025 |
| CRE 251 | `cre251` | 200L | computer_ed | 2024/2025 |
| CRE 323 | `cre323` | 300L | business_ed, computer_ed | 2025/2026 |
| CRE 325 | `cre325` | 300L | business_ed, computer_ed | 2025/2026 |
| CRE 329 | `cre329` | 300L | computer_ed | 2025/2026 |
| CRE 351 | `cre351` | 300L | business_ed, computer_ed | 2025/2026 |
| CRE 425 | `cre425` | 400L | computer_ed | 2024/2025 |
| ECE 451 | `ece451` | 300L | computer_ed | 2025/2026 |
| ECO 101 | `eco101` | 100L | business_ed | 2025/2026 |
| ECO 102 | `curr_eco102_100l_second` | 100L | business_ed | 2024/2025 |
| ECO 201 | `eco201` | 200L | business_ed | 2025/2026 |
| ECO 202 | `curr_eco202_200l_second` | 200L | business_ed | 2024/2025 |
| EDA 222 | `eda222` | 200L | art_ed | 2024/2025 |
| EDA 272 | `eda272` | 200L | art_ed | 2024/2025 |
| EDA 348 | `eda348` | 300L | art_ed | 2024/2025 |
| EDU 101 | `edu101` | 100L | art_ed, business_ed, computer_ed, industrial_tech | 2025/2026 |
| EDU 102 | `edu102` | 100L | art_ed, biology_ed, chemistry, integrated_science, mathematics, physics_ed | 2025/2026 |
| EDU 202 | `curr_edu202_100l_second` | 100L | art_ed, biology_ed, chemistry, integrated_science, mathematics, physics_ed | 2024/2025 |
| EDU 211 | `curr_edu211_100l_first` | 100L | art_ed, biology_ed, business_ed, chemistry, computer_ed, home_economics, industrial_tech, integrated_science, mathematics, physics_ed | 2024/2025 |
| EDU 211 | `edu211` | 200L | art_ed, biology_ed, business_ed, chemistry, computer_ed, home_economics, industrial_tech, integrated_science, mathematics, physics_ed | 2025/2026 |
| EDU 221 | `edu221` | 200L | art_ed, biology_ed, business_ed, chemistry, computer_ed, home_economics, industrial_tech, integrated_science, mathematics, physics_ed | 2025/2026 |
| EDU 311 | `edu311` | 400L | art_ed, biology_ed, business_ed, chemistry, computer_ed, home_economics, industrial_tech, integrated_science, mathematics, physics_ed | 2025/2026 |
| EDU 341 | `edu341` | 300L | art_ed, biology_ed, chemistry, integrated_science, mathematics, physics_ed | 2025/2026 |
| EDU 431 | `edu431` | 400L | art_ed, biology_ed, chemistry, integrated_science, mathematics, physics_ed | 2025/2026 |
| EDU 432/433 | `edu432433` | 400L | art_ed, biology_ed, chemistry | 2024/2025 |
| EDU 441 | `curr_edu441_400l_second` | 400L | art_ed, biology_ed, business_ed, chemistry, computer_ed, home_economics, industrial_tech, integrated_science, mathematics, physics_ed | 2024/2025 |
| FAA 122 | `faa122` | 100L | art_ed | 2024/2025 |
| FAA 262 | `faa262` | 200L | art_ed | 2024/2025 |
| FAA 281 | `faa281` | 200L | art_ed | 2025/2026 |
| FAA 282 | `faa282` | 200L | art_ed | 2024/2025 |
| FAA 303 | `faa303` | 300L | art_ed | 2025/2026 |
| FAA 329 | `faa329` | 300L | art_ed | 2025/2026 |
| FAA 353 | `faa353` | 300L | art_ed | 2025/2026 |
| FAA 365 | `faa365` | 300L | art_ed | 2025/2026 |
| FAA 370 | `faa370` | 200L | art_ed | 2024/2025 |
| FAA 385 | `faa385` | 300L | art_ed | 2025/2026 |
| FAA 389 | `faa389` | 300L | art_ed | 2025/2026 |
| FAA 442 | `faa442` | 400L | art_ed | 2024/2025 |
| FAA 453 | `faa453` | 400L | art_ed | 2025/2026 |
| FAA 461/465 | `faa461465` | 400L | art_ed | 2024/2025 |
| FAA 465 | `faa465` | 300L | art_ed | 2025/2026 |
| FAA 472 | `faa472` | 400L | art_ed | 2024/2025 |
| FAA 484 | `faa484` | 400L | art_ed | 2024/2025 |
| FAA 488 | `faa488` | 400L | art_ed | 2024/2025 |
| FAA 489 | `faa489` | 400L | art_ed | 2025/2026 |
| GSP 102 | `gsp102` | 100L | art_ed, business_ed, chemistry, computer_ed, home_economics, industrial_tech, integrated_science, mathematics, physics_ed | 2024/2025 |
| GSP 105 | `gsp105` | 100L | business_ed, chemistry | 2025/2026 |
| GSP 106 | `curr_gsp106_100l_second` | 100L | business_ed | 2024/2025 |
| GSP 106 | `curr_gsp106_200l_second` | 200L | art_ed | 2024/2025 |
| GSP 207 | `gsp207` | 200L | biology_ed, business_ed, computer_ed, industrial_tech | 2025/2026 |
| HHE 163 | `hhe163` | 100L | home_economics | 2025/2026 |
| HHE 231 | `hhe231` | 200L | home_economics | 2025/2026 |
| HHE 261 | `hhe261` | 200L | home_economics | 2025/2026 |
| HHE 361 | `hhe361` | 300L | home_economics | 2023/2024 |
| HHE 411 | `hhe411` | 400L | home_economics | 2025/2026 |
| HND 431 | `hnd431` | 300L | home_economics | 2025/2026 |
| ITE 102 | `curr_ite102_100l_second` | 100L | industrial_tech | 2024/2025 |
| ITE 104 | `ite104` | 100L | industrial_tech | 2024/2025 |
| ITE 106 | `curr_ite106_100l_second` | 100L | industrial_tech | 2024/2025 |
| ITE 111 | `ite111` | 100L | industrial_tech | 2025/2026 |
| ITE 112 | `curr_ite112_100l_second` | 100L | industrial_tech | 2024/2025 |
| ITE 121 | `ite121` | 100L | industrial_tech | 2025/2026 |
| ITE 124 | `curr_ite124_100l_second` | 100L | industrial_tech | 2025/2026 |
| ITE 204 | `ite204` | 200L | industrial_tech | 2025/2026 |
| ITE 212 | `ite212` | 200L | industrial_tech | 2024/2025 |
| ITE 222 | `ite222` | 200L | industrial_tech | 2025/2026 |
| ITE 226 | `ite226` | 200L | industrial_tech | 2024/2025 |
| ITE 231 | `ite231` | 200L | industrial_tech | 2025/2026 |
| ITE 232 | `ite232` | 200L | industrial_tech | 2024/2025 |
| ITE 233 | `ite233` | 200L | industrial_tech | 2025/2026 |
| ITE 244 | `ite244` | 200L | industrial_tech | 2024/2025 |
| ITE 251 | `ite251` | 200L | industrial_tech | 2025/2026 |
| ITE 256 | `ite256` | 200L | industrial_tech | 2024/2025 |
| ITE 261 | `ite261` | 200L | industrial_tech | 2024/2025 |
| ITE 264 | `ite264` | 200L | industrial_tech | 2024/2025 |
| ITE 305 | `ite305` | 300L | industrial_tech | 2024/2025 |
| ITE 306 | `csc201` | 300L | industrial_tech | 2024/2025 |
| ITE 307 | `ite307` | 300L | industrial_tech | 2025/2026 |
| ITE 307 | `phy102` | 300L | industrial_tech | 2024/2025 |
| ITE 308 | `ind101` | 300L | industrial_tech | 2024/2025 |
| ITE 313 | `ite313` | 300L | industrial_tech | 2025/2026 |
| ITE 321 | `ite321` | 300L | industrial_tech | 2025/2026 |
| ITE 333 | `csc101` | 300L | industrial_tech | 2024/2025 |
| ITE 335 | `phy101` | 300L | industrial_tech | 2025/2026 |
| ITE 341 | `ite341` | 300L | industrial_tech | 2024/2025 |
| ITE 351 | `ite351` | 300L | industrial_tech | 2024/2025 |
| ITE 353 | `ite353` | 300L | industrial_tech | 2025/2026 |
| ITE 355 | `ite355` | 300L | industrial_tech | 2024/2025 |
| ITE 361 | `ite361` | 300L | industrial_tech | 2025/2026 |
| ITE 401 | `ite401` | 400L | industrial_tech | 2025/2026 |
| ITE 409 | `ite409` | 400L | industrial_tech | 2024/2025 |
| ITE 413 | `ite413` | 400L | industrial_tech | 2025/2026 |
| ITE 422 | `curr_ite422_400l_second` | 400L | industrial_tech | unknown |
| ITE 425 | `ite425` | 400L | industrial_tech | 2025/2026 |
| ITE 435 | `ite435` | 400L | industrial_tech | 2025/2026 |
| ITE 436 | `ite436` | 400L | industrial_tech | 2024/2025 |
| ITE 437 | `ite437` | 300L | industrial_tech | 2025/2026 |
| ITE 442 | `ite442` | 400L | industrial_tech | 2024/2025 |
| ITE 451 | `ite451` | 400L | industrial_tech | 2025/2026 |
| ITE 461 | `ite461` | 400L | industrial_tech | 2025/2026 |
| ITS 133 | `its133` | 100L | integrated_science | 2025/2026 |
| ITS 433 | `its433` | 400L | integrated_science | 2025/2026 |
| MCB 101 | `mcb101` | 100L | biology_ed | 2025/2026 |
| MKT 222 | `mkt222` | 200L | computer_ed | 2024/2025 |
| MKT 301 | `mkt301` | 200L | business_ed | 2025/2026 |
| MKT 331 | `mkt331` | 400L | business_ed | 2025/2026 |
| MKT 431 | `mkt431` | 400L | business_ed | 2025/2026 |
| MTH 113 | `mth113` | 100L | chemistry, computer_ed, industrial_tech, physics_ed | 2025/2026 |
| MTH 114 | `mth114` | 100L | chemistry, computer_ed, integrated_science, physics_ed | 2024/2025 |
| MTH 114 | `curr_mth114_200l_second` | 200L | integrated_science | 2024/2025 |
| MTH 215 | `mth215` | 200L | computer_ed, mathematics | 2024/2025 |
| MTH 216 | `curr_mth216_200l_second` | 200L | computer_ed, mathematics | 2024/2025 |
| MTH 311 | `mth311` | 300L | mathematics | 2025/2026 |
| MTH 321 | `mth321` | 300L | chemistry | 2025/2026 |
| MTH 327 | `mth327` | 400L | mathematics, physics_ed | 2025/2026 |
| MTH111 | `mth111` | 100L | chemistry, computer_ed, industrial_tech, integrated_science, mathematics, physics_ed | 2024/2025 |
| PHY 103 | `phy103` | 200L | integrated_science | 2025/2026 |
| PHY 111 | `phy111` | 100L | integrated_science | 2025/2026 |
| PHY 116 | `curr_phy_116` | 100L | computer_ed | 2024/2025 |
| PHY 118 | `phy118` | 100L | chemistry, computer_ed, physics_ed | 2024/2025 |
| PHY 121 | `phy121` | 100L | physics_ed | 2025/2026 |
| PHY 251 | `phy251` | 200L | physics_ed | 2025/2026 |
| PHY 311 | `phy311` | 300L | chemistry | 2025/2026 |
| PHY 322 | `phy322` | 300L | physics_ed | 2025/2026 |
| PHY 331 | `phy331` | 300L | physics_ed | 2025/2026 |
| PHY 362 | `phy362` | 400L | physics_ed | 2025/2026 |
| PHY 421 | `phy421` | 400L | physics_ed | 2025/2026 |
| PHY 451 | `phy451` | 400L | physics_ed | 2025/2026 |
| PHY116 | `phy116` | 100L | computer_ed, physics_ed | 2024/2025 |
| PSB 211 | `psb211` | 100L | biology_ed | 2025/2026 |
| PSB 241 | `psb241` | 200L | biology_ed | 2025/2026 |
| PSB 272 | `psb272` | 300L | biology_ed | 2024/2025 |
| PSB 274 | `psb274` | 300L | biology_ed | 2024/2025 |
| PSB 301 | `psb301` | 300L | biology_ed | 2024/2025 |
| PSB 313 | `psb313` | 400L | biology_ed | 2025/2026 |
| PSB 441 | `psb441` | 400L | biology_ed | 2025/2026 |
| SED 101 | `sed101` | 100L | biology_ed, chemistry, integrated_science, mathematics, physics_ed | 2025/2026 |
| SED 102 | `curr_sed102_100l_second` | 100L | biology_ed, chemistry, integrated_science, mathematics, physics_ed | 2024/2025 |
| SED 111 | `sed111` | 100L | biology_ed | 2025/2026 |
| SED 201 | `sed201` | 200L | biology_ed, chemistry, integrated_science, physics_ed | 2025/2026 |
| SED 212/222 | `sed212222` | 200L | chemistry | 2024/2025 |
| SED 214 | `sed214` | 200L | biology_ed | 2025/2026 |
| SED 302 | `curr_sed302_300l_second` | 300L | biology_ed, chemistry, integrated_science, mathematics, physics_ed | 2024/2025 |
| STA 131 | `sta131--home_economics~industrial_tech--200l--first--2025-2026` | 200L | home_economics, industrial_tech | 2025/2026 |
| STA 132 | `sta132` | 100L | industrial_tech, mathematics | 2024/2025 |
| STA 206 | `sta206` | 200L | computer_ed | 2024/2025 |
| STB 211 | `stb211` | 200L | biology_ed | 2025/2026 |
| VTE 203 | `vte203` | 200L | business_ed, computer_ed, industrial_tech | 2024/2025 |
| VTE 402 | `vte402` | 400L | business_ed, computer_ed, home_economics, industrial_tech | 2024/2025 |
| VTE 404 | `vte404` | 400L | business_ed, computer_ed, home_economics, industrial_tech | 2024/2025 |
| ZEB 301 | `zeb301` | 300L | biology_ed | 2024/2025 |
| ZEB 303 | `curr_zeb303_400l_first` | 400L | biology_ed, integrated_science | 2025/2026 |
| ZEB 303/304 | `zeb303304` | 400L | biology_ed | 2024/2025 |
| ZEB 311 | `zeb311` | 300L | biology_ed | 2025/2026 |
| ZEB 402 | `curr_zeb402_400l_second` | 400L | biology_ed | 2024/2025 |
| ZEB 404 | `curr_zeb404_400l_second` | 400L | biology_ed | 2024/2025 |
| ZEB 452 | `curr_zeb452_400l_second` | 400L | biology_ed | 2024/2025 |
| ZEB 472 | `curr_zeb472_400l_second` | 400L | biology_ed | 2024/2025 |

## Failed/unmapped/non-exam PDFs
No exam PDFs failed download/OCR/numbered-question parsing or department/level mapping. Two non-exam PDFs were excluded:
- `papers/bus101/1777475902359_Babalola Samuel CV .pdf` — not a past-question exam (CV or unrelated iPRICE document)
- `papers/ite441/1783393669928_iPRICE.pdf` — not a past-question exam (CV or unrelated iPRICE document)

## PDFs with unknown printed/recorded session
- `papers/gsp201/1790813223832_PEACE AND CONFLICT STUDIES - GSP 201.pdf.pdf` (not assigned an invented year)
- `papers/ite232/1783271165417_principle of electricity ii- ITE 232.pdf.pdf` (not assigned an invented year)
- `papers/ite442/1783271405126_building construction technology IV -ITE 422.pdf.pdf` (not assigned an invented year)

## Review diagnostics
- `provenance.json`: exact bucket/local paths and pages for every group.
- `paper_analysis.json`: all mapped exam metadata and extracted candidate questions.
- `storage_inventory.json`, `extraction_report.json`, `ocr_report.json`: completeness and extraction audit.
- `mapping_issues.json`, `metadata_conflicts.json`, `cross_level_offerings.json`, `low_confidence_ocr.json`: mandatory review flags.
- `duplicate_uploads.json`, `excluded_pdfs.json`, `rejected_fragments.json`, `semantic_review.json`: inclusion/exclusion rationale.

## Samples

- **ITE 303 / 300L / near / 2 appearances / 2024/2025, 2025/2026**: State any five (5) objectives of maintenance in vocational education

- **ITE 407 / 400L / near / 2 appearances / 2024/2025, 2025/2026**: Business location refers to the geographical area or site where a business enterprise is established and operated. State any ten factors to be consider when choosing a business location with two importance each.

- **CRE 423 / 400L / near / 2 appearances / 2024/2025, 2025/2026**: Describe a data dictionary in two (2) points. Mention four (4) information that can be stored by a data dictionary.

- **BIO 351 / 300L / near / 2 appearances / 2024/2025, 2025/2026**: State Mendel's Law of Segregation and Law of Independent Assortment. Explain the chromosomal basis of cach law. (
