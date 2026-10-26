# Curriculum Validation Report

## Source package

- Original scan: `YABATECH_IN_AFFILIATION_WITH_UNN_DEPARTMENTS_AND_THE_COURSES_THEY.pdf`
- Structured OCR: `YABATECH UNN courses.json`
- Tabular OCR: `YABATECH_UNN_courses.csv`
- Human-readable extraction: `YABATECH UNN courses by department.md`

The source PDF has 124 scanned pages and no usable text layer. The JSON, CSV, and Markdown all stem from that same scan, so agreement between them is not treated as independent verification.

## Current validation gate

The extraction contains 2,246 course appearances across eleven named departments. It identifies 966 distinct code-and-title pairs.

- 165 appearances / 94 distinct code-and-title pairs carry the extraction's `verified_against_scan_image` evidence and may be offered by the seed preview.
- 1,280 OCR-clean appearances are retained as **derived**. They are not automatically seeded because their source page has not yet been visually verified.
- 801 appearances are held for **review** because they are duplicate scan copies, have unreadable or doubtful units, rely on an inferred value, or fail a printed-total check.
- 72 source appearances have no readable unit.

This is intentionally conservative. A row is not promoted merely because an OCR value looks plausible.

## Catalogue model

`course_catalog/{courseId}` stores a canonical verified course identity: code, official title, and verified unit where consistent.

`curriculum_associations/{associationId}` stores each verified offering: course reference, department, programme duration, level, semester, option, units, general/option-specific scope, source page, and verification state.

Past-question data remains in the existing `courses` and `papers` collections. The curriculum catalogue does not create paper years or overwrite those records.

## Seed behavior

The Admin Courses **Seed Data** panel requests a server-side preview first. It reports new versus reused courses and associations, plus excluded review rows. Confirmation writes only missing verified documents in batches of 400, uses deterministic IDs, and records a protected `admin_logs` event. Repeating a completed operation only reuses existing IDs; it does not overwrite admin-managed data.

## Review required before wider coverage

The remaining 1,280 derived rows and 801 review rows need page-by-page visual confirmation against the PDF before their departments, options, levels, units, and programme scope can be safely added to the automatic catalogue.

No full-PDF visual verification has been claimed or performed by this implementation.
