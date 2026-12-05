# LLMeeting review scope
Review runtime logic, user interactions, packaging and meaningful regression tests,
including service-worker.js, app.js, provider-page.js and debateEngine.js.
Large source files are not assumed safe merely because of their size.
An isolated snapshot includes older unchanged files as additions. Paths and bytes
match the release candidate. Review Markdown plans under docs/superpowers as
historical context. Binary assets, the browser test lockfile, and MissionCenter
records are outside the snapshot. Packaging and locale checks run in the real repo.
Prioritize correctness, privacy, accessibility and recovery defects.
Do not require live AI account credentials or send prompts as part of review.
