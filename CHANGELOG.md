# Changelog

All notable changes to this project are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.7.0] - 2026-12-16

### Added

- **"Find where to read this book" command.** From a book note, it opens a
  title search on CremaClub or on 웹러브 북스, which searches Millie, CremaClub,
  Ridi and other subscription services together.

### Changed

- **The README no longer says storing YES24 data is fine.** YES24's FAQ allows
  only temporary caching of product information, so the README now states that
  and how to turn the auto-filled sections off. Behaviour is unchanged.
- **The same book from several providers is now one search result.** Hits are
  merged by ISBN13, or by title, first author and publisher when the ISBNs
  differ or one is missing, and the row names every provider that had it.
  Volumes, marked editions and reissues from another year stay separate.
- **New installs search all providers at once.** The default strategy is now
  `fanout`, since `sequential` stops at the first provider with results and
  leaves nothing to merge. A saved setting is left as it is.

## [1.6.1] - 2026-11-10

### Fixed

- **A sequential search that failed at every provider said nothing either.**
  #69 closed this for fanout, the strategy the setting offers second;
  sequential is the default. The registry dropped its failures instead of
  collecting them, so there was nothing for the search modal to report. Both
  strategies now return the same shape and the modal treats them alike.

### Changed

- **Aladin's connection test now names the shutdown instead of reporting an
  unknown error.** The domain answers `errorCode 999` to every caller since
  the Open API was retired, which could only be classified as UNKNOWN. The
  check now answers from the retirement date itself, without spending a
  request.

## [1.6.0] - 2026-11-04

### Fixed

- **A provider key could look configured while this machine had nothing behind
  it.** `data.json` stores the key's id and travels with a synced vault, while
  the keychain holding the value stays on the machine. On a second device the
  row therefore read as configured, every search through that provider failed
  on a missing key, and nothing said so. The key row now warns when the value
  is absent here.
- **A search that failed at every provider showed an empty list and said
  nothing.** Fanout catches each provider's failure into a field the search
  modal never read, and unlike sequential search it did not even log one, so
  an expired key was indistinguishable from a book nobody stocks. A fanout
  search that comes back with nothing now names the providers that failed and
  reports the first reason.
- **The Aladin settings card and the settings intro still described the
  shutdown as upcoming.** Both now say it happened, and the intro lists the
  four providers search actually uses.

### Changed

- **Aladin is no longer registered for search.** Its Open API stopped serving
  existing TTB Keys on 2026-10-30, so anyone with a key stored was paying for
  a dead request in front of every search, and the failure was silent:
  sequential search moves to the next provider, and fanout files the error in
  a field the search modal never reads. The provider itself stays, because the
  used-book price command and the settings card still use it.

## [1.5.1] - 2026-11-03

### Fixed

- **Open Library's Healthcheck reported every failure as a network problem.**
  A 5xx or an unreadable body is already classified by the search path, so the
  button now shows that code instead, the way the other three providers
  already do.
- **Google Books cover URLs carried a run of `&`.** Stripping `zoom` and
  `edge=curl` each left its separator behind. A browser ignores the empty
  parameters, but the URL is written into the note's frontmatter.

## [1.5.0] - 2026-10-29

### Fixed

- **The settings tab's intro line stopped describing a sprint that ended.**
  It said "Sprint S1 in progress, only Aladin is wired up so far" and
  listed Aladin first, both untrue since YES24 became the default provider.
  It now names the five providers and the default order.

### Changed

- **The settings tab is declarative, so its rows appear in Obsidian's settings
  search.** The tab returns `getSettingDefinitions()` instead of building rows
  in `display()`. On Obsidian 1.13 and later the framework renders those
  definitions and indexes every one of them for search, which `display()`
  never did.

  API keys bind to the `secret` control, which stores the `app.secretStorage`
  id that 1.4.0 already moved them to. The healthcheck buttons and the Naver
  migration helper keep their buttons, through `render` rows.

  The "발급 페이지 열기" button beside each key field becomes a link in that
  field's description, because a declarative row gives its one control slot to
  the key itself.

  Raises `minAppVersion` from 1.11.4 to **1.13.2**, the release that added the
  secret control. Installs on an older Obsidian stop being offered updates.

  Closes #11, blocked since the v1.2.2 rollback: adopting the declarative API
  used to mean losing key masking and the healthcheck buttons, because it
  replaces `display()` rather than composing with it. Both holes are closed
  upstream now.

## [1.4.0] - 2026-10-19

### Changed

- **API keys moved out of `data.json` into Obsidian's keychain.** The four
  provider keys now live in `app.secretStorage`, and the plugin's settings
  file keeps only each secret's id. A synced vault no longer carries key
  material. Keys already configured are moved on first load, the plaintext
  copies are deleted, and a Notice reports that it happened.

  **The keychain is local to one vault on one device, and is not synced.** A
  second machine has to point the setting at a key again. That is the trade:
  the keys stop travelling inside a file that syncs.

  Each key field is now a keychain picker instead of a masked text box, so a
  key another plugin already holds can be selected rather than pasted again.

  Raises `minAppVersion` from 1.4.4 to **1.11.4**, the release that added
  `SecretStorage`. Installs on an older Obsidian stop being offered updates.

  Closes #48 and unblocks #11: the declarative `secret` control persists a
  reference to a stored secret rather than the secret itself, so it could not
  be adopted while the keys still lived in `data.json`.
## [1.3.1] - 2026-10-18

### Added

- A Buy Me a Coffee link (`fundingUrl`), so the plugin page in Obsidian
  shows a way to support the plugin.

## [1.3.0] - 2026-10-16

### Fixed

- **"Check used-book price (Aladin)" now says the API is gone instead of
  reporting no listings.** From 2026-10-30 the command stops before the
  request and shows a Notice naming the shutdown. Without the guard the
  failure was silent in the worst way: Aladin answers HTTP 200 for
  everything, and `searchUsedPrices` returns `[]` for a response carrying no
  `item`, which the command renders as "중고 매물 없음": a dead API read back
  to the user as a successful lookup, and in `section` output mode as a row
  appended to their note. The date is compared on the local calendar, not
  UTC, so the cutover lands at midnight where the user is rather than 09:00
  KST. Aladin's notice gives the date without a time, so the feature turns
  off at the start of the 30th; a possibly-working last day is worth less
  than a wrong price in a note. Used-book pricing has no replacement
  provider, and YES24's Open API does not expose one.
  a note has no usable ISBN, the refresh falls back to a title search — and
  YES24's `goods/itemList` carries no `contentDetail`, so `normalizeYes24Item`
  produced `description: ''` rather than `undefined`. That empty string was
  written straight into the auto-block, blanking text the user could see. Two
  changes: the refresh now skips an empty description rather than writing it
  through (a stale description beats a destroyed one), and the update path runs
  the same `enrich()` the create path already did, so the lean result is topped
  up from the detail endpoint before anything is written. The ISBN branch was
  never affected — it already queried the detail endpoint.
- **Custom templates now carry the required YES24 credit.** Setting
  `templateFile` bypasses the built-in skeleton, and with it the attribution
  footer — so template users silently lost the credit and product link YES24's
  terms require. The credit is appended to a rendered template when it is
  required and not already present. Optional credits (Aladin's) are *not*
  appended: editing someone's own layout uninvited is only justified by the
  compliance case. Two new template variables, `{{credit}}` and
  `{{tableOfContents}}`, let a template place both explicitly — previously the
  only option was assembling a credit from `{{provider}}` and `{{providerUrl}}`
  by hand, which assumed the template author knew the provider's terms.

- **YES24 notes now carry the required source credit and product link.** The
  footer that writes an attribution line was gated on `provider === 'aladin'`,
  so every note built from YES24 — the Korean primary since the provider
  landed — got none. YES24's Open API FAQ makes both the credit
  (「도서 정보가 노출되는 화면에 예스24 출처 표기」) and a link to the product page
  (「도서 상세 정보 또는 구매 관련 영역에서 예스24 상품 상세페이지로 연결」) a condition
  of use, so unlike Aladin's this one is not behind `aladinCreditEnabled` —
  a toggle would let a user switch off compliance without knowing it. Notes
  already created are **not** rewritten; the fix applies to notes created from
  here on.
- Search results name the source by its brand rather than its slug — the meta
  line already carried `book.provider`, but as the raw id (`yes24`). It now
  resolves through the registry to the provider's own `displayName` (`YES24`,
  `Kakao (다음 도서)`), which is the same requirement applied to the other
  screen that shows book data.

### Added

- **Review notes are created automatically.** Marking a book `reading` or
  `read` now also creates `Review - <title>.md` in a `Reviews/` folder
  beside the notes folder, with a backlink to the book. `wishlist` does not
  trigger one, and an existing review is left alone, so re-marking a book is
  idempotent. Shipped in the `v1.2.5` GitHub release on 2026-08-29 but never
  reached anyone: `manifest.json` still said `1.2.4`, and Obsidian installs
  the release whose tag matches the manifest version. 1.3.0 is the first
  release that actually delivers it.
- **Table of contents in new notes.** YES24's detail endpoint returns a
  publisher-supplied `tableOfContents`, which the provider was discarding even
  though the README already advertised it as something YES24 supplies and
  Aladin did not. New notes now get a `## Table of Contents` section, filled
  from that field and refreshable by "Update book info in current note" through
  its own `BOOKSEARCH:TOC-*` marker pair — so refreshing the description can't
  disturb it and vice versa. The heading is written **only when the book
  actually has one**: no other provider supplies a table of contents, and some
  YES24 titles lack it, so an unconditional heading would leave an empty
  section on most notes. Costs no extra request — `enrich()` already fetches
  `contentDetail` for the book the user picks. Notes created before this
  change are never retrofitted; a missing marker pair leaves the body
  untouched, same contract as the description block.
- **YES24 provider** (`yes24`) — Korean primary, replacing Aladin ahead of its
  API shutdown. Search via `goods/itemList`, ISBN lookup and detail via
  `goods/itemDetail?detail=Y`, `X-API-KEY` header auth, 20,000 requests/day on
  the free key tier. Settings card with a masked key input and a healthcheck
  button, same as the other providers.
- Optional `BookProvider.enrich()` hook. YES24's search endpoint omits
  `subTitle` and `pages`, so those are fetched once for the book the user
  actually picks rather than once per search hit. Enrichment failures fall
  back to the unenriched book — a note is never blocked on it. The overlay
  skips keys the detail response left empty, so a field the search result had
  already supplied is never blanked by the top-up.
- YES24 author-string parser (`src/util/yes24-author-parser.ts`). YES24 sends
  slash-separated role groups (`유발 하라리 저/조현욱 역/이태수 감수`) where Aladin
  parenthesizes roles, so the grammars share no tokens and this is a separate
  parser rather than a rework of the Aladin one — which leaves with the Aladin
  provider anyway. Role vocabulary was drawn from ~260 author strings sampled
  across 10 category queries.

### Changed

- Korean primary provider is now YES24: `priorityOrder` defaults to
  `['yes24', 'kakao', 'google', 'openlibrary']`. Aladin stays registered and
  keeps working for anyone holding a valid TTB Key until 2026-10-30, but is no
  longer queried first. Measured against a 12-ISBN sample, YES24 resolved 12/12
  lookups with `pages` on 11 (the miss is a foreign-language title) and
  `goodsSortNm` on 12 — recovering the `subtitle`, `category`, and `total`
  frontmatter fields that Aladin's shutdown would otherwise have emptied.
  An existing `data.json` overrides that default, so on first load a saved
  `priorityOrder` without `yes24` gets it spliced in ahead of `aladin` and is
  written back once, stamped in `yes24PriorityMigratedAt`. Without the
  migration the registry appends the unlisted provider last, and under the
  default `sequential` strategy the new primary would never have been reached
  on an upgrade. The stamp is what keeps it a one-time move: `priorityOrder`
  is free text in the settings tab, so re-splicing on every load would make
  dropping `yes24` impossible.
- The Aladin settings card now carries the shutdown dates, and the README
  documents the migration plus the one feature with no replacement (used-book
  price check — no Korean bookstore exposes used listings via API, and all
  three disallow the corresponding pages in `robots.txt`).

Development-toolchain only from here — none of the rest reaches the bundled
`main.js`.

- `vitest` and `@vitest/coverage-v8` 3.2.7 -> 4.1.11, as one grouped bump now
  that the group actually pairs them. 55 tests pass on Node 20 / 22 / 24. (#24)
- Ignore the `coverage/` output of `npm run test:coverage`, and document in
  CONTRIBUTING that npm 10.8.1 cannot install vitest 4's rolldown binary.
- Declare the floor as `engines.npm >= 10.8.2` with `engine-strict=true`, so a
  broken npm aborts with `EBADENGINE` rather than installing a tree whose tests
  cannot run. 10.8.2 rather than 10.9: `actions/setup-node` gives Node 20.x npm
  10.8.2, so a higher floor would fail the required `build (20.x)` check.
- Releases now go through a PR: `main` enforces its checks on admins too, and
  the tag is pushed separately afterwards. CONTRIBUTING carries the revised
  steps.
- Corrected the last release step: a version bump needs no PR to
  `obsidianmd/obsidian-releases`. `community-plugins.json` has no version field
  and this plugin is already listed; Obsidian reads the repo's `manifest.json`
  for the latest version and fetches files from the matching GitHub release. The
  old wording implied a per-release submission that does not exist.
- Dropped Node 20 from the CI matrix, leaving `build (22.x)` and `build (24.x)`
  as the required checks, and declared `engines.node >= 22.12.0`. vitest 5
  requires `^22.12.0 || ^24.0.0 || >=26.0.0`, so `npm ci` on `20.x` aborts with
  `EBADENGINE` under `engine-strict=true`. The branch-protection contexts were
  updated before this change landed — dropping `20.x` from the matrix while
  `build (20.x)` was still required would leave that check permanently
  unreported, and `enforce_admins` allows no admin bypass to merge past it.

## [1.2.4] - 2026-08-23

### Fixed

- Price Watch heading detection now anchors to the start of a line
  (`/^## Price Watch$/m`) instead of a bare substring match. A note that
  mentioned `## Price Watch` inside inline code or prose was previously read
  as an existing heading, so subsequent rows appended with no heading above
  them. Rows still landed in the note (nothing was overwritten); only the
  heading was missing. (#15)

### Changed

Development-toolchain only — none of this reaches the bundled `main.js`.

- Dependabot's `vitest` group now actually holds `vitest` and
  `@vitest/coverage-v8` together. Grouping them (#21) was not enough: Dependabot
  assigns a dependency by group specificity rather than declaration order, and
  it ranks `dependency-type` above `patterns`, so `@vitest/coverage-v8` kept
  falling into the broader `dev-dependencies` group. #22 then shipped `vitest`
  alone and failed `npm ci` with ERESOLVE against the pinned peer — the very
  split the group was added to prevent. The `dev-dependencies` group now
  excludes both patterns explicitly.
- Created the `dependencies` and `github-actions` labels that
  `.github/dependabot.yml` asks for; every Dependabot PR had been opened with a
  "labels could not be found" warning instead.
- Patch-level dev-dependency bumps: `@types/node` 26.1.2 → 26.2.0, `esbuild`
  0.28.1 → 0.28.2, `eslint` 10.8.0 → 10.8.1, `globals` 17.9.0 → 17.11.0,
  `happy-dom` 20.11.1 → 20.11.2, `typescript-eslint` 8.66.0 → 8.67.0. (#20)

## [1.2.3] - 2026-08-09

### Fixed

- **Concurrent edits to a note are no longer overwritten.** Appending a Price
  Watch row and refreshing the auto-filled description both read the note,
  built a new body from it, and wrote that back. Anything typed in between —
  and an Aladin price lookup leaves a whole network round-trip of room — was
  silently discarded. Both paths now use `Vault.process()`, which reads and
  writes as one atomic operation.
- Sentence case in six UI strings: four settings names ending in `Key` → `key`,
  plus the `Reading log` and `Price check` headings.

### Security

Development-toolchain only — the packages below live in `devDependencies` and
never reach the bundled `main.js`.

- Bumped `vitest` 2.1.9 → 3 and `@vitest/coverage-v8` to match, clearing two
  critical advisories in `@vitest/mocker` (arbitrary file read/execute while
  the Vitest UI server is listening). Dependabot never proposed this because
  the fix needs a major bump — `npm audit` surfaced it instead. With the
  follow-up `npm audit fix` for transitive `brace-expansion` and `fast-uri`
  advisories, `npm audit` goes from 9 vulnerabilities to 0.

### Changed

- Dependency bumps: `eslint` 9 → 10, `@types/node` 22 → 26, `happy-dom` 15 →
  20, `esbuild` 0.25.5 → 0.28.1 (includes a path-traversal fix in esbuild's
  dev server), `eslint-plugin-obsidianmd` 0.4.1, `globals`, `typescript-eslint`,
  and the `actions/checkout` + `actions/setup-node` CI actions to v7.
- Configured `obsidianmd/ui/sentence-case` with this plugin's own vocabulary
  (acronyms, provider brand names, and an ignore list for Korean UI copy and
  literal placeholder strings), taking lint from 48 warnings to 2. The rule
  stays on so it keeps checking English UI strings.

## [1.2.2] - 2026-08-07

### Reverted

- **Rolled back M5 (declarative settings API from v1.2.0).** In Obsidian 1.13+,
  overriding `PluginSettingTab.getSettingDefinitions()` causes the framework
  to render the declarative UI **in place of** our `display()` implementation,
  not alongside it as we had assumed. That regressed several UX affordances:
  API-key password masking (values shown as plaintext), the reveal toggle,
  the per-provider **Healthcheck** buttons, the "Open migration helper" and
  "발급 페이지 열기" action buttons — all vanished from the settings tab.
  The current `SettingControl` union has no `secret`/`password` variant and
  no idiomatic way to embed the healthcheck action affordances we rely on,
  so a partial declarative footprint can't preserve the tab. The v1.0.1
  community-plugin reviewer's warning about `getSettingDefinitions()` will
  come back — accepting that in exchange for correct UX and no plaintext
  key exposure. Deleted `src/ui/settings-definitions.ts`.

## [1.2.1] - 2026-08-07

### Changed

- Swapped `contentEl.createEl('div', ...)` for the more idiomatic
  `contentEl.createDiv(...)` in `DuplicateModal`, following the
  `obsidianmd/prefer-create-el` guideline. Purely stylistic — behavior
  unchanged.

### Removed

- The temporary "_Screenshots coming soon_" placeholder from `README.md`
  (and its accompanying `<!--...-->` template block). Real screenshots
  will land later without a preview note in the meantime — placeholder
  text was tripping the community-plugin reviewer.

### Notes

The reviewer also recommended migrating the `.setWarning()` button call
to `.setDestructive()`. That API requires Obsidian ≥ 1.13.0, but our
`minAppVersion` is still `1.4.4` for backward compatibility. Deferred
until we bump `minAppVersion` in a future release.

## [1.2.0] - 2026-08-07

### Added

- **Declarative settings API (Obsidian 1.13+ Settings search)** —
  `BookMetasearchSettingTab.getSettingDefinitions()` now returns a
  `SettingDefinitionItem[]` describing every user-facing setting in one
  place (`src/ui/settings-definitions.ts`), so Obsidian 1.13+'s built-in
  Settings search bar can find and jump to each option. The existing
  `display()` still owns rendering (including action-only rows like
  provider healthcheck buttons that don't map to declarative controls);
  the two code paths run in parallel and don't compete. Each control's
  `key` matches its `BookMetasearchSettings` field, so the framework's
  default `getControlValue`/`setControlValue` handle read/write with no
  glue. `aliases` are added on every control to widen search recall
  (e.g. `["ttb", "aladin", "api key"]` for the Aladin TTB Key). Resolves
  the Obsidian community-plugin review warning shipped since v1.0.1.

### Changed

- `obsidian` devDependency bumped `1.12.3 → 1.13.1` to pick up the
  `SettingDefinitionItem` types.

## [1.1.0] - 2026-08-07

### Added

- **Vitest test infrastructure** — colocated `*.test.ts` files, `happy-dom`
  environment, `obsidian` module aliased to a local mock so pure utilities can
  be unit-tested without an Obsidian runtime. CI (`.github/workflows/lint.yml`)
  now runs `npm test` in addition to lint + build. (M0-A)
- **Auto-dumped diagnostics notes** — when a provider healthcheck or the
  migration helper fails, the plugin writes a redacted diagnostics note to
  `errorDumpFolder` so users have a concrete artifact to attach to bug
  reports. API keys, tokens, secrets, and passwords are automatically masked
  based on the setting field name suffix. New settings: `errorDumpEnabled`
  (default `true`), `errorDumpFolder` (default
  `85. References (Book Search)/_errors`). (M0-B)
- **Migration banner state tracking** — new `migrationCompletedAt` and
  `migrationBannerDismissedAt` settings persist across reloads, and a new
  one-line `Notice` on startup points anpigon users to the migration helper.
  The banner suppresses itself once the user hits "완료" or "나중에" in the
  MigrationModal. Pure helper `shouldShowMigrationBanner` is exported from
  `src/migration/naver-detector.ts` for direct unit testing. (M0-C)
- **Auto-filled Abstract / Description section** — new notes created via
  "Search books" and "Search books by ISBN" now populate the
  `## Abstract / Description` auto-block with the provider's `description`
  field (Aladin subInfo, Kakao contents, Google Books description, Open
  Library first sentence). The `Update book info in current note` command
  refreshes the same block on demand while preserving edits made outside
  the `BOOKSEARCH:AUTO-START/END` markers. New setting: `autoFillDescription`
  (default `true`). (M0-D)
- **ISBN13 vault-wide duplicate detection** — before creating a new book
  note, the plugin scans the vault for existing `type: reference` notes with
  a matching ISBN10 or ISBN13. On match, `DuplicateModal` offers four
  actions: open existing / update existing / create anyway (ignore dedup) /
  cancel. `VaultBookIndex` runs incrementally via `metadataCache.on('changed')`
  and `vault.on('delete'/'rename')` hooks. New setting: `duplicateAction`
  (default `'ask'`; also supports `'open'`, `'update'`, `'error'` for
  headless workflows). (M1-A)
- **Reading Log workflow** — three new commands ("Mark book as
  wishlist / reading / read") stamp the active note's `status` frontmatter
  and record `startedAt` / `finishedAt` YYYY-MM-DD dates automatically on
  transition (idempotent — existing stamps are preserved). New notes get a
  configurable initial status (default `wishlist`). Commands are only active
  on `type: reference` notes tagged `book`. New settings:
  `readingStatusEnabled` (default `true`), `initialStatus` (default
  `'wishlist'`). Replaces the hardcoded `status: inProgress` on new notes. (M1-B)
- **Insert book citation at cursor** — new editor command searches all
  configured providers and emits a wikilink at the current cursor position.
  When the vault already has a matching book note (by ISBN), the link
  targets that note's basename; otherwise it emits an unresolved wikilink
  (Obsidian's standard "click to create" flow). Two link styles are
  available: `wikilink` (`[[Title]] (Author, Year)`) and `wikilink-alias`
  (`[[target|Author, Year — Title]]`). New settings: `citationStyle`
  (default `'wikilink'`), `citationOnMissing` (default `'insert-only'`;
  also supports `'create-note'` for auto-note-creation workflows). (M2)
- **Aladin used-book price check** — opt-in "Check used-book price (Aladin)"
  command extends Aladin's `ItemLookUp.aspx` with `OptResult=subInfo,usedList`
  to fetch used-book minimum prices across three channels (aladinUsed /
  spaceUsed / userUsed). Results surface either as a transient Notice
  (default) or appended as timestamped rows to a `## Price Watch` section at
  the note bottom. Deliberately kept OUT of the `Book` frontmatter schema
  via a separate `PriceQuote` type so re-checks don't produce diff noise on
  provider-derived fields. New settings: `priceCheckEnabled` (default
  `false`, explicit opt-in), `priceOutputMode` (default `'notice-only'`). (M3)

### Fixed

- **Migration modal no longer forgets its own completion.** Previously the
  "완료" button in `MigrationModal` only saved the TTB Key — the intended
  `migrationCompletedAt` timestamp was documented in a comment but never
  written, so the migration banner would (silently) have reappeared on every
  reload once the banner logic went live. (M0-C)

### Notes

Everything above is targeted for the next release as v1.1.0. M1 (ISBN vault
dedupe + Reading Log), M2 (citation insert), M3 (Aladin used-price), and M4
(distribution polish) land in follow-up releases.

## [1.0.1] - 2026-08-02

### Changed

- Docs updated to reflect the plugin being accepted into the Obsidian
  community-plugin directory.

## [1.0.0] - 2026-07-30

### Added

- 4-provider metasearch: Aladin (Korean primary), Kakao (Korean recall),
  Google Books (foreign primary), Open Library (foreign covers / ISBN
  fallback).
- Two strategies: sequential fallback (default) and parallel Fanout with
  ISBN13 dedupe.
- Commands: Search books · Search by ISBN · Search based on current note ·
  Update book info · Naver→Aladin migration helper.
- Template file support with `{{variable}}` substitution; Templater
  `<% ... %>` blocks preserved for post-creation execution.
- Frontmatter customization: `useDefaultFrontmatter` toggle, key-case
  conversion (`as-is` / `camelCase` / `snake_case` / `kebab-case`),
  additional YAML fragment with `{{variable}}` substitution.
- Cover image download to a configurable folder.
- 37 ISO 639-1 locale codes for cross-provider language filtering.
- API keys masked in settings UI with click-to-reveal.
- Cover thumbnails in search results (opt-in).
- Naver EOL migration helper that detects an existing
  `obsidian-book-search-plugin` config and guides users through Aladin
  setup.

[Unreleased]: https://github.com/bongho/obsidian-book-metasearch/compare/1.7.0...HEAD
[1.7.0]: https://github.com/bongho/obsidian-book-metasearch/compare/1.6.1...1.7.0
[1.6.1]: https://github.com/bongho/obsidian-book-metasearch/compare/1.6.0...1.6.1
[1.6.0]: https://github.com/bongho/obsidian-book-metasearch/compare/1.5.1...1.6.0
[1.5.1]: https://github.com/bongho/obsidian-book-metasearch/compare/1.5.0...1.5.1
[1.5.0]: https://github.com/bongho/obsidian-book-metasearch/compare/1.4.0...1.5.0
[1.4.0]: https://github.com/bongho/obsidian-book-metasearch/compare/1.3.1...1.4.0
[1.3.1]: https://github.com/bongho/obsidian-book-metasearch/compare/1.3.0...1.3.1
[1.3.0]: https://github.com/bongho/obsidian-book-metasearch/compare/1.2.4...1.3.0
[1.2.4]: https://github.com/bongho/obsidian-book-metasearch/compare/1.2.3...1.2.4
[1.2.3]: https://github.com/bongho/obsidian-book-metasearch/compare/1.2.2...1.2.3
[1.2.2]: https://github.com/bongho/obsidian-book-metasearch/compare/1.2.1...1.2.2
[1.2.1]: https://github.com/bongho/obsidian-book-metasearch/compare/1.2.0...1.2.1
[1.2.0]: https://github.com/bongho/obsidian-book-metasearch/compare/1.1.0...1.2.0
[1.1.0]: https://github.com/bongho/obsidian-book-metasearch/compare/1.0.1...1.1.0
[1.0.1]: https://github.com/bongho/obsidian-book-metasearch/compare/1.0.0...1.0.1
[1.0.0]: https://github.com/bongho/obsidian-book-metasearch/releases/tag/1.0.0
