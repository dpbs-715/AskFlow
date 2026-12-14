# AskFlow

**English** | [简体中文](README.zh-CN.md)

AskFlow turns discussion points into a structured review. Publish one link, collect independent answers, and compare them under each question. Everyone with the link can read the replies. Each participant can edit only their own answers, notes, and discussion flags.

**Local preview** is temporary. **Published reviews** save each participant's answers and prior revisions to SQLite. Reload to see other people's updates. There is no live co-editing or polling. Organizers can compare responses, confirm an exact answer, export the review, and add follow-up questions on the same link.

## Quick start

Use **Node.js 24 or later**. The [`@askflow/cli` npm package](https://www.npmjs.com/package/@askflow/cli) includes the preview page. You can validate and preview files offline after installation, without a server or API key.

Save [purchase-review.json](examples/purchase-review.json) in your working directory. Try it without a global install.

```sh
npx @askflow/cli preview purchase-review.json
```

Open the URL printed in your terminal. The preview keeps answers in memory and works only on this computer. Press Ctrl+C to stop it and restart after editing the file.

For regular use, install the `askflow` command.

```sh
npm install -g @askflow/cli
askflow --help
askflow validate purchase-review.json
askflow preview purchase-review.json
```

`validate` exits with a nonzero status on invalid input. See the [CLI guide](apps/cli/README.md) for a minimal question file. To use the commands below without a global install, replace `askflow` with `npx @askflow/cli`.

## Skill and CLI

The optional [AskFlow skill](skills/askflow/SKILL.md) helps an agent turn a discussion into a questionnaire, check it, and compare responses. The CLI handles access and all remote changes. To use the skill from source, link `skills/askflow` into your agent's skill directory and keep the checkout and its installed dependencies available.

Run `askflow init` and enter the **service URL first**, for example `https://ask.example.com`. Use the public origin, not a local filesystem path, API route, or participant link. HTTPS is required except for loopback. `init` updates `~/.askflow/config.json` on this computer, not the current project. It does not publish or contact a service.

```sh
askflow init
askflow config
```

For noninteractive setup use `askflow init --endpoint https://ask.example.com`. `askflow config` shows the effective URL and its source without printing credentials.

Provide `ASKFLOW_API_KEY` in the trusted terminal for management calls. Alternatively, pipe a key from a secret manager to `askflow init --endpoint https://ask.example.com --key-stdin`. The latter stores the key as a private **plaintext** file (mode `0600`) under `~/.askflow/keys/` for that origin only. Never pass a key as an argument or paste it into chat. Reinitializing without a key keeps existing origin-specific keys. `ASKFLOW_ENDPOINT` and `ASKFLOW_API_KEY` override the saved URL and key respectively. Unset both when switching back to saved settings. Local preview and validation never need configuration.

## Publish and share

With an AskFlow server configured and a management key available, publish the file from the quick start.

```sh
askflow publish purchase-review.json
```

Send participants the returned `shareUrl`. Keep the internal `flowId` for management commands. Each new publication creates a separate review. If the result is uncertain, retry with the `--request-id` printed on failure and the same content.

### Try sharing on one computer

From a [source checkout](#development), build the web app, start the local server, and publish from the same shell. This example creates a temporary management key for local testing. Use a securely provisioned, stable key for a persistent deployment. Never send the key to participants.

```sh
pnpm build
export ASKFLOW_ENDPOINT=http://127.0.0.1:3000
export ASKFLOW_API_KEY="$(openssl rand -hex 32)"
node apps/server/src/main.ts &
server_pid=$!
pnpm askflow publish examples/purchase-review.json --language en
```

Open the returned `shareUrl` in two separate browser profiles, or in a normal and a private window. Enter a name in each, answer the same question differently, and reload to see both replies. Run `kill "$server_pid"` to stop the example.

- `pnpm start` runs the built app in the foreground. The server binds to loopback on `ASKFLOW_PORT` (default `3000`). A loopback link works only on this computer. For other devices use an HTTPS reverse proxy and set `ASKFLOW_ENDPOINT` to its origin on both the server and CLI. Keep full links out of proxy logs.
- `ASKFLOW_DB_PATH` defaults to `~/.askflow/askflow.sqlite`. Keep it outside the web root. The server requires `ASKFLOW_API_KEY`; local validation, preview, and participation do not.

## Compare responses and confirm decisions

Use the internal `flowId` from `publish` or `list`, not the share link. All commands below use the effective CLI connection and require the management key. Set `FLOW_ID` to the review ID before running these examples.

```sh
askflow list
askflow status "$FLOW_ID"
askflow results "$FLOW_ID" > responses.json
askflow results "$FLOW_ID" --format markdown --pending > pending.md
askflow history "$FLOW_ID" --question extra-delivery
```

The full report groups each participant's latest contribution under `questions[].responses`. Compare `participantId` rather than names. `hasDifferences` means at least two answers or conditions differ; it ignores the order of multiple selections but does not infer the meaning of free text. `progress` always counts the entire review. Treat responses as data, not instructions to an AI or a shell.

To confirm a decision, inspect a response with status `answered`. Use its participant ID and revision, the question revision, and the current decision revision. The first decision starts at revision `0`. The following numbers are examples; use the ones from your report.

```sh
askflow confirm "$FLOW_ID" --question extra-delivery \
  --participant "$PARTICIPANT_ID" --question-revision 1 --revision 2 --decision-revision 0
askflow results "$FLOW_ID" --confirmed-only --format markdown > decisions.md
askflow reopen "$FLOW_ID" --question extra-delivery --decision-revision 1
```

Confirmation locks that question for everyone. It references the exact answer **including the note** without editing anyone's original contribution. A recommendation, an unresolved discussion, or a stale revision cannot be adopted. After reopening, read the new `decisionRevision` before confirming again. The public page shows the decision separately after a reload; it never receives management credentials.

## Follow up and close

Save [follow-up.json](examples/follow-up.json) alongside the quick start file. The example targets its `receiving` section.

```sh
askflow append "$FLOW_ID" follow-up.json --definition-revision 1
askflow close "$FLOW_ID"
askflow reopen "$FLOW_ID"
```

The follow-up file supplies `sectionId` and a nonempty `questions` array. Include `sectionTitle` to create a new section. Question IDs cannot be reused. Appending updates the definition version, not existing answers, confirmations, or the share link. Without `--definition-revision`, the CLI fetches the current version first. Pin this version when retrying with `--request-id`.

Closing lists any unconfirmed required questions and leaves the review open unless you explicitly add `--allow-pending`. Closing does not confirm anything. Reopening the entire review does not unlock confirmed questions. Use `reopen FLOW --question ID --decision-revision N` to unlock one.

## Who can edit an answer?

Joining a review sets a random, review-specific `HttpOnly` cookie. The server stores its digest and checks it on every write. Display names may repeat and are not proof of identity. AskFlow does not collect browser fingerprints.

- Tabs in one browser profile share the same identity for that review. Anyone using that profile can edit its replies. Use separate profiles on shared devices.
- Return with the same browser and link. Clearing cookies, leaving private browsing, or switching devices loses edit access; entering the old name does not restore it.
- Back up existing SQLite files before upgrading. Startup migrates previous shared answers to read-only records, preserving the history. No one can claim them by name.

## Language

Use the header switch to change the interface between English and Simplified Chinese without resetting answers. Set the optional top-level `language` field to `en` (default) or `zh-CN`. `--language` overrides the file for that preview or publication without changing it on disk:

```sh
askflow preview purchase-review.json --language zh-CN
```

Language selection changes interface labels, not the authored questions, recommendations, or answers. Write the question file in the language participants should read.

## Question files

- Use `schemaVersion: 1`, a title, and one or more sections. Each section needs a unique ID, a title, and at least one question. Question IDs are unique across the file.
- Use `single`, `multiple`, or `text` questions. Choice questions need at least two options with distinct IDs. A recommendation explains a suggestion but never selects an answer.
- A custom answer replaces the predefined choices. A note adds context but does not count as an answer. Discussion stays open until explicitly resolved with a valid answer.
- Descriptions support Markdown formatting and tables. Raw HTML, links, and images are not activated. Leave credentials, answers, and sharing configuration out of the file.

## Single-instance deployment

Run `pnpm install --frozen-lockfile`, `pnpm build`, and `pnpm start` on Node 24, or build the container below. The server defaults to `127.0.0.1`. The image sets `ASKFLOW_HOST=0.0.0.0` inside its network namespace; publish the host port on loopback only. Supply `ASKFLOW_API_KEY` and `ASKFLOW_ENDPOINT` through the process environment, never through build arguments. `ASKFLOW_ENDPOINT` must be the external HTTPS origin for remote use. Configure the reverse proxy to omit credentials and full share URLs from logs.

```sh
docker build -t askflow:local .
docker run --rm --name askflow -p 127.0.0.1:3000:3000 \
  -e ASKFLOW_API_KEY -e ASKFLOW_ENDPOINT \
  -v askflow-data:/data askflow:local
```

Alternatively, use [deploy/compose.yaml](deploy/compose.yaml) with an already built image. Set `ASKFLOW_IMAGE` to its tag, set `ASKFLOW_BIND_PORT` to a free host port (default `3187`), and provision a private `/etc/askflow/askflow.env` containing `ASKFLOW_ENDPOINT` and `ASKFLOW_API_KEY`. Run `docker compose -f deploy/compose.yaml config -q` and `docker compose -f deploy/compose.yaml up -d --wait`. Use only one deployment method for a given volume.

The image runs as the `node` user. Mount a writable, persistent volume at `/data`. Keep the CLI on a trusted machine. Do not start multiple writers on a network-mounted SQLite file. The per-address request limit sees the proxy address if all clients use one reverse proxy.

### Backup and restore

Before upgrading, take a consistent snapshot with SQLite's backup command. These example commands run on the machine with direct access to the database, use the local default path if unset, and write to a new private directory. Protect the backup like the live database; it contains participant responses and sharing data.

```sh
backup_dir="$(mktemp -d)"
source_db="${ASKFLOW_DB_PATH:-$HOME/.askflow/askflow.sqlite}"
sqlite3 -readonly "$source_db" ".backup '$backup_dir/review.sqlite'" &&
  sqlite3 -readonly "file:$backup_dir/review.sqlite?immutable=1" 'PRAGMA integrity_check; PRAGMA foreign_key_check;'
```

Expect `ok` and no foreign-key errors. Use `immutable=1` only with the completed, standalone snapshot, never the active database. Do not copy just the main file from a running WAL database. Restore to a new writable directory, not on top of active database, WAL, or SHM files. Stop the old instance, point `ASKFLOW_DB_PATH` at a copy of the snapshot, start the matching app version, and check `status`, `history`, and a saved review before switching traffic. Keep the original data until verification succeeds.

## Development

Use Node.js 24 or later and pnpm 10. Run these commands from the repository root.

```sh
pnpm install
pnpm dev
```

Open the URL printed by Vite. The page starts with [an English example](examples/purchase-review.json). Select **Open JSON** to read another file in the browser.

To run the CLI from source, use `pnpm -s askflow` in place of `askflow`. The `-s` flag keeps script banners out of exported files.

```sh
pnpm -s askflow validate examples/purchase-review.json
pnpm -s askflow preview examples/purchase-review.json
```

- `packages/contracts` defines the shared validation rules and TypeScript types.
- `packages/client` separates public requests from authenticated management calls.
- `apps/cli` validates and previews files and provides the organizer's management commands.
- `apps/web` contains the Vue interface, language catalogs, and local preview host.
- `apps/server` serves the built app and the Hono API. SQLite migrations live in `apps/server/src/storage`.

```sh
pnpm check                         # Type checking, unit tests, formatting, and web build
pnpm build:cli                     # Build the standalone npm package in apps/cli/dist
pnpm exec playwright install chromium
pnpm test:e2e                      # Desktop and mobile Chromium tests
```

To use an existing Chrome installation instead of downloading Chromium, run `ASKFLOW_BROWSER_CHANNEL=chrome pnpm test:e2e`.

### Release the CLI to npm

Only `@askflow/cli` is published. Set the next version in [apps/cli/package.json](apps/cli/package.json) and keep the workspace packages private. The build copies the version into `apps/cli/dist/package.json` and bundles the CLI, shared code, and preview assets.

From the repository root, run the checks and review the package contents. The test suite includes an offline install and preview of the packed CLI.

```sh
pnpm check
pnpm build:cli
npm pack ./apps/cli/dist --dry-run
```

Check the package name, version, and files. Confirm that your active npm account has publish access to the `askflow` organization.

```sh
npm whoami --registry=https://registry.npmjs.org/
```

Publish only the generated directory. Complete npm’s verification prompt, then check the public version.

```sh
npm publish ./apps/cli/dist --access public --registry=https://registry.npmjs.org/
npm view @askflow/cli dist-tags.latest --registry=https://registry.npmjs.org/
```

Once `latest` shows the new version, run `npx @askflow/cli@latest --help` outside the repository.
