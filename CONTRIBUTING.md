# Contributing

Thanks for your interest in Book Metasearch. This document covers the setup,
test, and release loop.

## Dev setup

```bash
git clone https://github.com/bongho/obsidian-book-metasearch.git
cd obsidian-book-metasearch
npm install
```

Point the build at a real vault's plugin folder so changes hot-reload:

```bash
export VAULT_PLUGIN_DIR="/path/to/vault/.obsidian/plugins/book-metasearch"
mkdir -p "$VAULT_PLUGIN_DIR"
cp manifest.json styles.css "$VAULT_PLUGIN_DIR/"
OUTDIR="$VAULT_PLUGIN_DIR" npm run dev
```

For hot-reload inside Obsidian, install [pjeby/hot-reload](https://github.com/pjeby/hot-reload)
via BRAT and drop an empty `.hotreload` file into the plugin folder.

## Test / lint / build

```bash
npm test           # Vitest, run once
npm run test:watch # Vitest, watch mode
npm run lint       # ESLint (obsidianmd rules + typescript-eslint)
npm run build      # tsc --noEmit + esbuild production bundle
npm run verify     # all three at once — the pre-merge check
```

CI (`.github/workflows/lint.yml`) runs `build → lint → test` on Node 22 / 24.
Failing tests and lint errors block merge.

Lint should sit at **0 errors and 2 warnings**. Both warnings are deliberate
and documented where they occur — a deprecated `setWarning()` call that can't
be replaced until `minAppVersion` rises, and the settings tab opting out of
the declarative API (see [#11](https://github.com/bongho/obsidian-book-metasearch/issues/11)).
If you see a third, it's yours.

`main` is protected on GitHub (not in-repo config): force-push and branch
deletion are blocked, and the three CI jobs must pass before merge. There's no
required review, since this is a solo-maintained repo. Change it under
**Settings → Branches**.

For a dependency bump, run `npm run verify` against the change locally rather
than trusting a green CI badge — CI installs from the PR's lockfile, which
tells you the install resolved, not that the new versions behave.

Test files live next to sources (`src/**/*.test.ts`). Pure utilities are
tested directly; anything that needs Obsidian APIs (`App`, `Vault`,
`SuggestModal`, `requestUrl`) is stubbed via `src/__mocks__/obsidian.ts` —
grow the stub as new call sites appear.

A test that calls a **real** endpoint instead of the stub needs
`// @vitest-environment node` at the top of the file. `vitest.config.ts` sets
`environment: 'happy-dom'` globally, and happy-dom enforces CORS, so the request
fails with `Cross-Origin Request Blocked` before it ever leaves the process —
even though the identical fetch works fine under plain Node. The failure names
CORS, not the API, which makes it easy to misread as a broken endpoint.

## Known constraints

**The Aladin provider is scheduled for removal, not broken.** Aladin stopped
issuing new API keys on 2026-09-04 and shuts the API down entirely on
2026-10-30. It stays *registered* — still working for anyone holding a valid TTB
Key — but was dropped from the default `priorityOrder` in favour of YES24. The
rationale lives next to the setting it governs, in `src/settings.ts` (see the
comment on `aladinSecretId`); this entry exists so the deadline is discoverable
without reading the source. Don't re-promote Aladin to the default order, and
don't delete `src/apis/aladin.ts` before the shutdown date — removal is v2.0.0.
The used-book price check goes with it and has no replacement: no Korean
bookstore exposes used listings through an API, and all three disallow the
equivalent pages in `robots.txt`.

**`@eslint/js` stays on 9.x while `eslint` itself is on 10.x.** This looks like
an oversight in `package.json` but isn't: `eslint-plugin-obsidianmd@0.4.1`
requires `@eslint/js@^9.30.1` directly, so `@eslint/js@10` — which wants an
`eslint@^10` peer — can't resolve in any combination. Bumping `eslint` alone
works, which is why the versions look mismatched. Dependabot will keep
proposing the `@eslint/js` major; it was closed unmergeable once already
(#6) and will stay that way until the plugin bumps its own requirement. Don't
re-debug the resolver.

**npm 10.8.1 installs no rolldown binary; `npm ci` needs >= 10.8.2.** vitest 4
pulls in rolldown, whose native binding ships as a platform-specific optional
dependency. npm 10.8.1 (bundled with Node 20.16) resolves `package-lock.json`
but installs none of them — `node_modules/@rolldown/` ends up holding only
`pluginutils`, and every `npm test` dies with `Cannot find module
'@rolldown/binding-wasm32-wasi'`. The lockfile is fine and vitest is fine; it is
the installer. Run installs with a newer npm, e.g.

    PATH="/opt/homebrew/opt/node@22/bin:$PATH" npm ci

The binding is architecture-native rather than Node-version-specific, so once it
is installed the default `node`/`npm` on the machine runs `npm test`,
`npm run verify`, and `npm run test:coverage` normally. CI is unaffected —
`actions/setup-node` ships a current npm on both matrix versions.

`package.json` declares `engines.npm >= 10.8.2` and `.npmrc` sets
`engine-strict=true`, so an npm below the floor now aborts the install with
`EBADENGINE` instead of quietly producing a tree whose tests cannot run.

The floor stays at 10.8.2 because that is what the evidence supports — a floor
is the lowest version observed working, not the newest available. It was also
forced by CI while the matrix carried `20.x`: `actions/setup-node` resolved
`20.x` to Node 20.20.2, which bundles **npm 10.8.2** — one patch above the
broken version — so a 10.9 floor would have failed the then-required
`build (20.x)` check. That constraint is gone now that `20.x` is dropped (`22.x`
gets 10.9.8, `24.x` gets 11.17.0), but raising the floor still needs an observed
failure to justify it. Versions observed installing
the binding correctly: 10.8.2 (linux-x64, CI), 10.9.4 (darwin-arm64, local),
11.17.0 (linux-x64, CI). Only 10.8.1 has been observed failing.

**`.npmrc` sets `legacy-peer-deps=true` because `npm ci` otherwise breaks on
every eslint release.** `eslint-plugin-obsidianmd@0.6.0` bundles plugins whose
peer range stops at eslint 9, while this repo is on 10. With strict peers, npm
ignored the locked eslint and asked for the newest one, so an unchanged lockfile
passed on 2026-12-10 and failed once eslint 10.17.0 came out on 2026-12-11. The
cost is that npm no longer rejects an incompatible peer at install time, so rely
on `npm run verify`. Remove the line once the plugin's bundled peers accept
eslint 10 and `npm ci` passes without it.

**Dependabot groups are resolved by specificity, not by declaration order.**
A group keyed on `dependency-type` outranks one keyed on `patterns`, so listing
a narrow `patterns` group first does not keep its packages out of a broader
dev-dependency group. `vitest` and `@vitest/coverage-v8` have to install as a
pair (exact peer pin), so `dev-dependencies` carries an explicit
`exclude-patterns` for them. Removing it puts the ERESOLVE split of #22 back.

**Merging anything under `.github/workflows/` needs the `workflow` OAuth
scope.** GitHub enforces this server-side, so with an HTTPS remote there's no
local-push workaround — run `gh auth refresh -s workflow` first.

## Adding a provider

1. Implement `BookProvider` from `src/apis/base.ts`:
   - `id`, `displayName`, `requiresAuth`
   - `healthcheck() → HealthStatus` (never throws)
   - `searchByQuery(q, opts) → Book[]` (throws `ProviderError` on failure)
   - `searchByISBN(isbn) → Book | null`
2. Register in `src/main.ts` `onload()` and add the id to `priorityOrder`
   default in `src/settings.ts`.
3. Add a settings UI card to `getSettingDefinitions()` in
   `src/ui/settings-tab.ts` — the tab is declarative, so a row is data, not a
   `new Setting(...)` call. Key material binds through
   `control: { type: 'secret' }`, which stores the `app.secretStorage` id in
   the settings field, never the key. Add the provider to `PROVIDERS` and its
   healthcheck row comes with it.
4. Every HTTP request must use Obsidian's `requestUrl()` — not `fetch()` —
   for CORS transparency and reliability.
5. Reuse pure utilities in `src/util/` (`isbn.ts`, `html.ts`,
   `language.ts`) rather than reimplementing.
6. Add a Vitest file covering the response-normalization path with a fixture
   payload. Capture the fixture from a real response rather than hand-writing
   it — field *population* differs from field *documentation*, and a list
   endpoint often omits what its detail endpoint returns. If you also write a
   throwaway probe against the live API, remember
   `// @vitest-environment node` (see Test / lint / build above) and don't
   commit it.
7. Step 2 changes the default *for new installs only*. `loadSettings()`
   shallow-merges a saved `data.json` over `DEFAULT_SETTINGS`, so an existing
   install keeps its old `priorityOrder` — and `ProviderRegistry`
   `resolveOrdered()` appends any id missing from that saved order **last**.
   Under the default `sequential` strategy the first non-empty result wins, so
   a new provider added this way is never reached on an upgrade, while every
   test still passes because fixtures are fresh installs. Write a one-time
   migration that splices the id into the saved order, gated on its own
   timestamp field — see `migratePriorityOrder` / `yes24PriorityMigratedAt` in
   `src/settings.ts`. The stamp is not optional: `priorityOrder` is a free-text
   field in the settings tab, so an ungated migration would re-splice the id
   every load and make removing the provider impossible.
8. If the provider has a detail endpoint richer than its search endpoint,
   don't merge the two with a plain spread. Every `normalize<X>Item` emits
   every `Book` key, filling `undefined` where the payload had nothing, so
   `{...searchHit, ...normalizeDetail(item)}` blanks any field the search hit
   supplied and the detail response omitted. Merge with something that skips
   `undefined` — see `mergeEnriched` in `src/apis/yes24.ts`.

## Release process

`main` requires the three `build` checks and admins are not exempt, so the
release commit goes through a PR like every other change. The tag is pushed
afterwards, on its own — branch protection does not cover tags.

1. On a branch, move the `## [Unreleased]` block in `CHANGELOG.md` to a new
   `## [x.y.z] - YYYY-MM-DD` heading, leaving `## [Unreleased]` empty above it.
   The next section header must be `## [`, not text, or the release-notes
   extractor won't stop.
2. `npm version --no-git-tag-version <x.y.z>` — bumps `package.json` and runs
   `version-bump.mjs` to sync `manifest.json` + `versions.json`, without making
   a commit or a tag. Plain `npm version` tags the branch commit, and a squash
   merge then orphans that tag.
3. Commit, push, open a PR, merge once the three checks pass.
4. `git checkout main && git pull`, then `git tag <x.y.z>` and
   `git push origin <x.y.z>`.
5. `.github/workflows/release.yml` runs on the tag push:
   - `npm ci && npm run build`
   - Attest provenance on `main.js` (+ `styles.css` if present).
   - Auto-extract release notes from `CHANGELOG.md` (that's why step 3 matters).
   - `gh release create --draft` uploads `main.js`, `manifest.json`,
     `styles.css`.
6. Review the draft on GitHub, then click Publish.

That's the whole release. **A version bump needs no PR to
[obsidianmd/obsidian-releases](https://github.com/obsidianmd/obsidian-releases)** —
`community-plugins.json` carries only `id`, `name`, `author`, `description`, and
`repo`, with no version field, and this plugin's entry is already in it. Per that
repo's own README, "the `manifest.json` in your repo will only be used to figure
out the latest version. Actual files are fetched from your GitHub releases," and
Obsidian "will look for your GitHub releases tagged identically to the version
inside `manifest.json`". So publishing the release is what ships the update.

The initial listing and those five directory fields are a different matter, and
the old answer — a PR against `community-plugins.json` — no longer works. That
repo stopped accepting pull requests (`GET
/repos/obsidianmd/obsidian-releases/pulls` returns 404) and the file is now a
mirror generated from the portal at
[community.obsidian.md](https://community.obsidian.md). Sign in there with the
Obsidian account that owns the listing, open the plugin's page, and edit the
field. Two things that cost time on 2026-11-12: the description is **not**
synced from `manifest.json`, so shipping 1.6.1 with a rewritten manifest
description changed nothing in the directory; and the `- This plugin has not
been manually reviewed by Obsidian staff.` suffix is appended by the mirror
generator, so don't paste it into the portal field.

A third thing, found on 2026-11-24 after twelve days of a stale listing:
the portal page holds **two** description fields. The short one at the
top feeds the hero paragraph, the page's `meta` / `og` / `twitter`
description tags, the generated `community-plugins.json` mirror, and the
plugin browser inside Obsidian. The longer **About** box in the sidebar
feeds none of them. Neither is labelled before you click it, so identify
the field by what it already contains, and verify afterwards by reading
the public page: if the `meta name="description"` tag still shows the old
text, you edited About. `community-plugins.json` is regenerated hourly at
about :20 UTC, so allow up to an hour before the directory and the in-app
plugin list catch up.

## Filing bugs

- If a healthcheck or migration fails, the plugin auto-writes a redacted
  diagnostics note under `85. References (Book Search)/_errors/` (or your
  configured folder). Attaching that file to the GitHub issue speeds up
  triage; API keys are masked automatically.
- Include Obsidian version + OS from `Settings → About` when the issue
  touches editor / vault behavior.

## License

MIT © 2026 BongHo Lee — contributions are accepted under the same license.
