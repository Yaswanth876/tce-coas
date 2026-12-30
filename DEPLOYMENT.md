# COAS deployment and recovery

## Release decision

The tested build runs locally. Keep production on hold until the data owner addresses [historical exposure](PRIVACY-REVIEW.md), approves durable hosting, and verifies backups and alerts. There has been no remote deployment or storage purchase. The blueprint retains the original Free plan as a placeholder. The image intentionally refuses to start without a volume at `/var/data`. Do not sync this draft.

The frontend uses Vite, React and BrowserRouter. The API is Node and Express with Sequelize and SQLite. CAT and assignment data pass through openpyxl. Terminal previews use pandas with xlrd or openpyxl. Headless LibreOffice Calc recalculates each report. There is no active FastAPI, OCR or Word ingestion service. The application assumes a single API process, shared course configuration and separate faculty files.

## Storage decision

| Option | Cost model | Changes and recovery |
| --- | --- | --- |
| One Render web service with a persistent disk | Paid compute plus approximately USD 0.25 per GB per month for disk. A 10 GB disk adds about USD 2.50 before compute, transfer and independent backups. | Smallest change. Keep one replica and the existing SQLite and file paths. Schedule SQLite-aware copies, export encrypted copies off the service and test recovery. Plan for deployment downtime. |
| Managed PostgreSQL and private object storage | For example, Supabase Pro starts around USD 25 per month plus API hosting, extra usage and independent object backups. | Requires approval for an engine change, schema and data migration, a private object adapter with authorization, temporary local processing, object lifecycle policies and separate database and object recovery. Better suited to multiple API replicas. |

For a single instance, I recommend the disk option after approval and a memory test using the largest expected class. No paid tier was selected. Check [Render pricing guidance](https://render.com/articles/how-much-does-cloud-application-hosting-cost-for-small-businesses), [Free limitations](https://render.com/docs/free), [disk recovery limits](https://render.com/docs/disks), [Supabase pricing](https://supabase.com/pricing) and [backup coverage](https://supabase.com/docs/guides/platform/backups) before purchase.

## Configuration

Use the example files only as templates. Never copy private development data into the image. Use a secret manager to generate at least 32 random bytes for each environment and store the base64 representation directly in the backend environment. A length and diversity check rejects obvious weak strings but cannot verify randomness.

| Variable | Meaning |
| --- | --- |
| `NODE_ENV` | `production` on the server. Use `development` only for local work. No accounts are seeded in either mode. |
| `PORT` | Supplied by the platform. Express defaults to 5000. Vite development runs on localhost port 3000. |
| `JWT_SECRET` | Backend signing key. Required for API and bootstrap. No fallback. Rotate the existing setting manually because Render generates a value only for new variables. Tokens expire in one hour and password changes invalidate existing tokens. |
| `CORS_ORIGIN` | Comma-separated exact frontend origins with scheme, hostname and optional port. HTTPS required in production. No wildcard, path or trailing slash. |
| `TRUST_PROXY_HOPS` | 0 for direct access. The draft uses 1 behind a trusted ingress. Verify the final proxy replaces or appends the correct client IP and that clients cannot reach the backend directly before enabling it. |
| `SQLITE_DB_PATH` | Container default `/var/data/attainment.db`. Relative local paths resolve under backend. |
| `UPLOADS_DIR`, `OUTPUTS_DIR` | Container defaults `/var/data/uploads` and `/var/data/outputs`. Use dedicated private directories, never a static directory. |
| `BACKUP_DIR` | Optional absolute private destination. If set, startup and hourly checks take a snapshot when the last completed copy is at least 24 hours old. Unset disables scheduling. Required for `npm run backup`. |
| `PYTHON_BIN` | Python 3.11 or later with requirements installed. Docker uses `/opt/venv/bin/python`. Set the full path locally if Python is outside PATH. |
| `PYTHON_STAGE_DIR` | Trusted scripts directory. Docker uses `/app`. Local example assumes commands run from `backend`. |
| `SOFFICE_BIN` | LibreOffice command path. Defaults to the standard Windows soffice.com path or libreoffice on Linux. Docker supplies `/usr/bin/libreoffice`. |
| `VITE_API_BASE_URL` | Public frontend build setting, for example `https://api.example.org`. Use the real API origin with HTTPS and no path or trailing slash. Rebuild on change. Never place a secret in a Vite variable. |
| `NODE_VERSION` | Static build runtime on Render. The draft requests Node 22. Use Node 22.12 or newer in that line. |
| Runtime internals | Docker sets `HOME=/home/node`. Worker processes use `OPENBLAS_NUM_THREADS=1` and `OMP_NUM_THREADS=1`. Python warnings default to ignore unless `PYTHONWARNINGS` is set. Standard PATH, temporary directory and Windows USERPROFILE settings support executable discovery and scratch files. npm build settings select the system SQLite library and local Node headers. |

The former `FRONTEND_URL` alias, `PYTHON_VERSION` environment setting and `TESSERACT_CMD` are unnecessary. Use npm and its lockfiles for these builds.

## Local checks

Run from the repository root in PowerShell. Use a fresh checkout or separate staging folder with no private input. The Docker test mount excludes the original environment files and database. The production build example uses a reserved test origin.

```powershell
Push-Location frontend
npm.cmd ci
$env:VITE_API_BASE_URL = 'https://api.example.org'
npm.cmd run build
npm.cmd audit
Pop-Location

docker build -t coas-check:local ./backend
$tests = (Resolve-Path backend/test).Path
docker run --rm --network none --mount type=tmpfs,dst=/var/data --mount "type=bind,src=$tests,dst=/app/test,readonly" coas-check:local npm test
```

The tests generate credentials in memory, create isolated test databases and run real Python and LibreOffice. The temporary mount above is only for automated tests. For local native testing, install backend dependencies with `npm ci`, the Python packages from `requirements.txt`, and LibreOffice Calc, then run `npm test` in `backend`. Use a trusted local environment. The suite creates synthetic files in a temporary directory.

## After approval

1. Confirm the release source has safe history and credentials. Secure all original files outside the working tree. Use an empty production database unless an approved import is separately validated.
2. If the disk option is approved, replace the placeholder backend plan and add a Render `disk` with a name, `mountPath: /var/data` and an approved `sizeGB`. Keep one instance. The entrypoint prepares this dedicated volume for UID 1000 and runs the service as the node user. Check the [blueprint specification](https://render.com/docs/blueprint-spec). Validate the final configuration again before syncing.
3. Set the exact frontend and API origins, rotate secrets, check the proxy path, and restrict the frontend CSP `connect-src` to the actual API origin once known. Confirm the static rewrite `/*` to `/index.html` by refreshing a nested page. Both services have automatic deployment disabled. Initial blueprint creation can still provision resources.
4. From the private backend shell running as the app user, run `npm run create-admin -- <institutional-email>` with your actual @tce.edu address in place of the placeholder. The CLI reads a hidden password or protected standard input and refuses a second admin. Never put a password on the command line. Use unique generated passwords of 12 or more characters and at most 72 UTF-8 bytes. Use the admin interface to create faculty and assign courses. Confirm no previously seeded accounts remain active.
5. Test with synthetic data on the approved host before any real upload. Confirm denied requests, HTTPS, backups, available memory, timeouts, disk capacity, restarts, downloads and report calculations against an independently verified sample. Test both a normal login and an unauthenticated deep link. Clear old PWA caches on shared devices.
6. Faculty need active assignment and ownership of files and reports. Admins can review and download across courses. Processing uses the caller's own inputs. Only admins can clear an entire course. Browser tokens are per-tab and remain accessible to same-origin JavaScript. The API uses in-memory limits of ten failed login or password-change attempts per IP per 15 minutes and 30 upload or processing requests per user per minute. These counters reset on restart.
7. CAT and assignment files must be value-only XLSX. Terminal accepts XLSX and legacy XLS with grade columns. The upload limit is 10 MiB. Use simple ASCII filenames. Export formulas as values first. Course and assignment rows must correspond in the expected order. Validate the spreadsheets before relying on reported grades.

## Backups and monitoring

Set `BACKUP_DIR` to a private encrypted filesystem outside upload, output and public directories. The snapshot files themselves are plaintext. A same-disk staging directory alone does not provide disaster recovery. On Render, arrange an approved encrypted off-host export, access limits, retention and capacity alerts. No snapshots are automatically deleted. Avoid simultaneous administrative resets during backups.

Run `npm run backup` from `backend`. The script takes an online SQLite backup, checks integrity and foreign keys, copies each registered upload and report, and publishes a SHA-256 manifest last. Incomplete snapshots have no manifest. A checksum detects accidental corruption and does not authenticate a maliciously replaced backup. Protect the destination against tampering.

Run `npm run restore -- <absolute-snapshot-directory> <new-absolute-directory>` using actual paths. Restore accepts a trusted source and refuses an existing destination. It checks the manifest and database, then remaps file and report paths only in the new copy. Historical audit log strings retain their original paths. Keep the target at its final location. To verify, start an isolated API using the restored database, uploads and outputs, compare report bytes and verify access controls. A live cutover requires separate approval. Never overwrite a running database or rely solely on disk snapshots for a live SQLite database.

Monitor `GET /api/health` for availability and database reads. Send alerts for sustained failures, 5xx events, disk pressure, restarts and missing successful backups for over 26 hours. Structured events include `request_failed` with a request ID, `audit_write_failed`, `intermediate_cleanup_failed`, `backup_failed`, `snapshot_operation_failed` and `backup_complete`. Do not send request bodies, tokens, workbook contents or raw database errors to external services. No live notification destination has been connected.
