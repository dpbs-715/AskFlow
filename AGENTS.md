# AskFlow project conventions

Use English for all project content outside `docs/`, including code, comments, default UI copy, error messages, tests, examples, and developer documentation. Keep translated UI strings only in their locale catalogs under `apps/web/src/i18n/`. Preserve the original language of user-provided questions and answers.

`docs/` contains local design notes and examples. Do not depend on these files at build time or in the test suite.
