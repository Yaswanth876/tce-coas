# Deployment readiness report

Branch `security/deployment-readiness`. Local checks used synthetic workbooks and isolated storage. A status of Done refers to the scope shown, never a live service.

| Check | Status | Evidence |
| --- | --- | --- |
| Verify architecture | Done | BrowserRouter, Vite, Express, Sequelize, SQLite, Python and Calc verified from imports and running jobs. Old FastAPI instructions replaced. |
| Preserve local files and untrack private material | Done | `git ls-files` returned no tracked environments, original database, Inputs or Demo. `git check-ignore` and local existence checks passed. |
| Check history | Done | 52 reachable commits and 5,941 blobs scanned before edits. Paths, type indicators and limits in [privacy review](PRIVACY-REVIEW.md). |
| Purge historical exposure and rotate credentials | Needs me | Owner authorization, provider access review and rotation required. No rewrite, force push or live changes. |
| Require signing key, remove seeded credentials and signup | Done | Startup rejected missing and weak keys. Tests confirmed zero initial users, one bootstrap success, second refusal, no register or dev login route, and password reset revocation. |
| Secure files and reports | Done | Tests covered anonymous, admin, unassigned, same-course faculty and revoked permissions including all three download routes, metadata, submission, review, processing, terminal preview and reset. Static paths return 404. |
| Sanitize current tree | Done | Synthetic fixture generator and blank workbook with 2,937 formulas. No constant student entries in the template input region. Historical originals remain local and in prior commits. |
| Compare storage and test persistence | Done | [Storage decision](DEPLOYMENT.md). Fresh server and separate Docker container read matching report bytes, five uploads and SQLite metadata. |
| Provision durable production storage | Needs me | Owner must approve a plan and disk or a separate migration. Existing Free setting cannot run the volume-gated container. |
| Configure containers, environments, origins, frontend hosting and rewrites | Done | Render JSON schema validated locally. Exact origin allowed, unlisted origin denied, wildcard and missing production CORS rejected. Insecure production build rejected. |
| Verify dependencies and build the backend | Done | Docker build succeeded after compiling native bindings against system SQLite. Package checks, imports, non-root runtime, missing-volume guard and real LibreOffice conversions passed. |
| Rate limits, headers and workbook validation | Done | Test observed HTTP 429, no-store and nosniff. Traversal filenames, wrong extensions, incorrect MIME types, fake content, formulas and oversized uploads were rejected without registered files. |
| Build frontend and audit packages | Done | Clean npm install and Vite production build passed with a reserved HTTPS origin. Both full npm audits reported zero known issues. The JS chunk triggered a size warning at about 584 kB. |
| End-to-end reporting | Done | HTTP test uploaded CAT1, assignment 1, CAT2, assignment 2 and terminal data. Early, mid, preview, final, report submission, admin review and download passed. Test reopened the XLSX and checked selected values. |
| Backups, restart and recovery | Done | Scheduler created a manifest in an isolated container. Manual backup and restore to a new directory passed. Existing target refused. Restored API returned byte-identical output and five matching files. |
| Local error monitoring | Done | Database health check and synthetic 500 event verified. Error body and log shared a correlation ID and excluded a random marker. |
| Encrypted external backup, retention and live alerts | Needs me | Approve the destination and retention policy, set `BACKUP_DIR`, arrange encrypted export and configure alert recipients. |
| Production deploy, proxy verification and live smoke test | Needs me | Approval and actual origins required. No Render resources changed. |

## Commands and results

- `git switch -c security/deployment-readiness` created a local branch. `git log --all --raw` and `git cat-file --batch` supported the read-only scan. `git rm --cached` untracked originals without removing working files. `git diff main --check` passed.
- `npm install` and `npm audit fix` updated lockfiles. `npm audit --json` returned zero findings for both projects. No forced dependency downgrade was used.
- `npm ci` followed by `npm run build` in a clean copy of tracked frontend files succeeded with `VITE_API_BASE_URL=https://api.example.org`. A negative test with HTTP failed as intended. Production URLs must be supplied during the real build.
- `docker build -t coas-check:local ./backend` passed. `pip check` passed in the image. Versions checked included pandas 2.2.3, openpyxl 3.1.5, xlrd 2.0.2, defusedxml 0.7.1 and LibreOffice 7.4.7.2. The app ran as UID 1000.
- `npm test` passed the native Windows workflow including restore. A Windows rerun hit an idle socket reset during fixture conversion. After switching the test to asynchronous conversion and fresh HTTP connections, both Windows tests passed. The final Linux run used `docker run --rm --network none` with a temporary data mount and read-only test directory, running `npm test`. Both tests passed. A separate named-volume run used a second container to check file counts, report bytes and `PRAGMA integrity_check`.
- The backup test invoked `node scripts/backup.js backup` and `node scripts/backup.js restore` in disposable test directories. A separate isolated container verified the scheduler, weak-key rejection and CORS startup checks.
- PyYAML and jsonschema validated `render.yaml` against [Render's published schema](https://render.com/schema/render.yaml.json) without submitting the project.
- Scope limits include no browser-driven production test, no production data import, no real student records used for workflow testing, no live provider checks, no certification of every grading formula, and no external monitoring or off-site restore drill. The suite also converted synthetic data to legacy XLS with LibreOffice, verified the terminal preview, rejected XLS on a CAT route and denied out-of-directory report paths for both roles. The earlier scan is bounded by the [privacy review](PRIVACY-REVIEW.md).

## Changed paths

The table uses paths relative to the repository root. Untracked means the original remains on disk. Run `git diff --name-status main...HEAD` for the exact path list.

| Area | Paths |
| --- | --- |
| Hosting and documentation | `.gitattributes`, `.gitignore`, `render.yaml`, `DEPLOYMENT.md`, `PRIVACY-REVIEW.md`, `RELEASE-CHECKS.md` |
| Backend packaging | `backend/.dockerignore`, `.env.example`, `.gitignore`, `Dockerfile`, `entrypoint.sh`, `package.json`, `package-lock.json`, `requirements.txt` under `backend/` |
| Backend application | `backend/server.js`, `config/{database,security}.js`, `database.sql`, `middleware/{auth,errorHandler,upload}.js`, `models/Report.js`, `routes/{admin,auth,configuration,processing,reports,subjects,uploads}.js` under `backend/` |
| Runtime and maintenance | `backend/utils/{access,activityLogger,devSeed,excelRecalculator,fileManager,phaseTracker,pythonExecutor}.js`, `scripts/{backup.js,create-admin.js,snapshot.py}`, `stage3_consolidate.py`, `validate_upload.py`, `data/blank.xlsx`, `test/{fake.py,security.test.js}` under `backend/` |
| Frontend | `frontend/.env.example`, `README.md`, `package.json`, `package-lock.json`, `vite.config.js`, `src/App.jsx`, `src/lib/api.js`, `src/pages/{AdminDashboard,Login,Profile,Settings,SubjectWorkspace}.jsx` under `frontend/` |
| Untracked originals | `backend/.env`, `frontend/.env`, `backend/attainment.db`, `backend/create_test_data.py`, `backend/data/template.xlsx`, `frontend/dev-log.txt`, `Inputs/` and `Demo/` |
