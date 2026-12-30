# Git exposure inventory

This inventory covers the 52 commits reachable from local refs before hardening. It records file types and indicators only. Treat the old repository and all clones as restricted until the data owner has reviewed exposure.

## Method and limits

A local scan enumerated changes with `git log --all -m --raw --no-abbrev --no-renames` and read 5,941 distinct historical blobs through `git cat-file --batch`. Checks covered environment keys, credentials and token patterns, institutional addresses, identifier and roster indicators, SQLite table presence, Office XML and legacy XLS cells. Vendored dependencies were checked for key and token markers. The scan did not decode video frames, OCR images or PDF pages, verify people's identities, assess remote permissions, or cover unreachable objects, forks, external caches or remote-only branches. A pattern match is a reason for review. It cannot distinguish real records from realistic samples.

## Credentials and configuration

| Historical path | Finding |
| --- | --- |
| `backend/.env` | JWT signing secret setting and operational paths. Treat the secret as exposed. |
| `frontend/.env` | Public API base URL only in checked versions. |
| `backend/.env.example`, `frontend/.env.example` | Example JWT setting on backend and endpoint configuration on frontend. Current JWT field is blank. |
| `backend/attainment.db` | Populated users, subjects, files, reports, processing logs and activity logs. Treat account records, password hashes and file references as compromised. |
| `backend/database.sql` | Example account insert with password material and a bcrypt hash. |
| `backend/utils/devSeed.js`, `frontend/src/pages/Login.jsx` | Hardcoded account identifiers and passwords. |
| `backend/routes/auth.js`, `backend/middleware/auth.js` | Fallback signing secret. |
| `frontend/src/lib/api.js`, `frontend/README.md` | Demo password and account creation instructions or logic. |
| `README.md`, `RUN_INSTRUCTIONS.md`, `backend/API_DOCUMENTATION.md`, `backend/SETUP_GUIDE.md` | Configuration and credential examples. No claim that all were live. |
| `Project informations` | Institutional email indicator. |
| `backend/node_modules/node-gyp/test/fixtures/server.key`, `backend/node_modules/dotenv/README.md` and `README-es.md` | Third-party test key and example key indicators. No evidence these were production keys. |

## Academic records and related material

Paths in each group share the listed classification. Filenames are given relative to every directory in that row.

| Directory or path | Files and type |
| --- | --- |
| Repository root | `22CS720.xlsx` and `CS1103_OFFICIAL_REPORT.xlsx` contain roster or report indicators. The first also has many distinct long numeric entries. |
| `Inputs/New Format Inputs/` and `data/new format/` | `CAMU-Ass 1-22CS620.xlsx`, `CAMU-Ass 2-22CS620.xlsx`, `CAMU-CAT 1-22CS620.xlsx` and `CAMU-CAT 2-22CS620.xlsx` have roster labels and assessment data structures. |
| `Inputs/New Format Inputs/` | `result_terminal_CS1101.xls` and `terminal marksheet.xlsx` have registration or roster indicators and terminal results. |
| `Inputs/Old format Inputs/`, `data/` and `data/Old format/` | `Assignment_1_Marks.xlsx`, `Assignment_2_Marks.xlsx`, `CAT_1_Marks.xlsx` and `CAT_2_Marks.xlsx` are assessment workbooks with roster labels. |
| Same three directories | `Cross platform -Ass 1 (1).xlsx`, `Cross platform -Ass 2.xlsx`, `Cross platform -CAT 1 (1).xlsx` and `Cross platform-CAT 2.xlsx` are alternate marks workbooks with roster labels. |
| Same three directories | `CS1103_END_SEM_REPORT.xlsx`, `FINAL_CO_ATTAINMENT_REPORT.xlsx`, `TERMINAL.xlsx` and `Terminal_Marks.xlsx` have grade or report indicators. |
| Same three directories | `CAT QP 1- PH0 (1).docx` and `CAT QP- PH0 2 (1).docx` are question papers with registration labels and document metadata. `Summarization.txt` is related material with no confirmed student match. |
| `data/` and `data/Old format/` | `CO ATTAINMENT TEMPLATE (1).xlsx` has roster fields. `CO_Attainment_Automation_System_Design.pdf` needs visual review if retained. |
| `backend/data/template.xlsx` | Legacy workbook with metadata and roster fields. Its replacement `backend/data/blank.xlsx` has no constant student entries in the input region and retains 2,937 formulas. |
| `backend/create_test_data.py` | Identifier-like sample strings. Current fixtures are generated in `backend/test/fake.py`. |
| `Demo/COAS Demo.mp4`, `frontend/dev-log.txt` | Potential screen or log exposure. Untracked as a precaution. Contents not certified clean. |

Historical source or documentation files `backend/stage2_marks.py`, `backend/stage3_consolidate.py`, `backend/stage4_attainment.py`, `backend/README.md`, `backend/DELIVERY_SUMMARY.md` and `backend/colab code and their explanation.txt` contain roster labels. Labels alone do not establish the presence of records.

## Owner actions before sharing

1. Restrict access to the repository, clones, CI artifacts, recordings and any exposed downloads. Have the institutional data owner review access history and determine whether incident reporting is required.
2. Rotate the JWT signing secret wherever reused. Reset previously seeded or exposed accounts, review unexpected registrations, invalidate sessions and retire old demo credentials. Avoid reusing the historical database for production.
3. Secure the local originals separately. The changed files are untracked in this branch. Switching to a branch that still tracks them may overwrite ignored files.
4. Decide whether to publish a new clean repository from the reviewed tree or authorize a coordinated history rewrite. For a rewrite, use a protected mirror, remove private paths across refs, redact remaining historical secrets, rescan, coordinate branch protection and fresh clones, and request provider cache and pull-request cleanup where needed. Do not publish the current branch with its original ancestors as a clean repository. See [GitHub sensitive-data removal](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository).
5. No history rewrite, remote changes, data deletion or production rotation was performed here.
