import { Editor, Notice, Plugin, TFile } from 'obsidian';

import type { Book, PriceQuote } from './apis/base';
import {
	ALADIN_API_RETIRED_ON,
	AladinProvider,
	isAladinApiRetired,
} from './apis/aladin';
import { GoogleBooksProvider } from './apis/google-books';
import { KakaoProvider } from './apis/kakao';
import { OpenLibraryProvider } from './apis/openlibrary';
import { ProviderRegistry } from './apis/registry';
import { Yes24Provider } from './apis/yes24';
import {
	detectAnpigon,
	shouldShowMigrationBanner,
} from './migration/naver-detector';
import {
	BookMetasearchSettings,
	DEFAULT_SETTINGS,
	migratePriorityOrder,
	planSecretMigration,
} from './settings';
import type { LegacySecretField } from './settings';
import { AvailabilityModal } from './ui/availability-modal';
import { DuplicateModal } from './ui/duplicate-modal';
import type { DuplicateAction } from './ui/duplicate-modal';
import { IsbnInputModal } from './ui/isbn-input-modal';
import { MigrationModal } from './ui/migration-modal';
import { BookSearchModal } from './ui/search-modal';
import { BookMetasearchSettingTab } from './ui/settings-tab';
import { formatCitation } from './util/citation';
import { appendPriceWatchRows, NoteWriter, READING_STATUS } from './writer/note-writer';
import { DuplicateBookError, VaultBookIndex } from './writer/vault-index';

/**
 * Book Metasearch — Obsidian plugin.
 *
 * Sprint S1 covers: BookProvider abstraction, Aladin search+lookup, search UI,
 * bongho-schema note writer, opt-in Naver EOL migration UX (Settings button),
 * and full command-palette parity with anpigon book-search.
 * Kakao / Google Books / Open Library land in S2.
 */
export default class BookMetasearchPlugin extends Plugin {
	settings!: BookMetasearchSettings;
	registry!: ProviderRegistry;
	yes24!: Yes24Provider;
	aladin!: AladinProvider;
	kakao!: KakaoProvider;
	google!: GoogleBooksProvider;
	openLibrary!: OpenLibraryProvider;
	writer!: NoteWriter;
	vaultIndex!: VaultBookIndex;

	async onload(): Promise<void> {
		await this.loadSettings();

		this.registry = new ProviderRegistry();
		this.yes24 = new Yes24Provider(() => this.secret(this.settings.yes24SecretId));
		this.aladin = new AladinProvider(() => this.secret(this.settings.aladinSecretId));
		this.kakao = new KakaoProvider(() => this.secret(this.settings.kakaoSecretId));
		this.google = new GoogleBooksProvider(() =>
			this.secret(this.settings.googleBooksSecretId),
		);
		this.openLibrary = new OpenLibraryProvider();
		// Registration order is the fallback order for providers absent from
		// `priorityOrder`; YES24 leads now that Aladin is winding down.
		this.registry.register(this.yes24);
		// Registering a retired provider would put a dead request in front of
		// every search by anyone who still has a TTB Key stored, and the failure
		// is silent: `sequential` moves on and `fanout` files the error in a
		// field the search modal never reads. The provider object stays, because
		// the used-price command and the settings card both still hold it.
		if (!isAladinApiRetired(new Date())) {
			this.registry.register(this.aladin);
		}
		this.registry.register(this.kakao);
		this.registry.register(this.google);
		this.registry.register(this.openLibrary);
		this.vaultIndex = new VaultBookIndex(this.app);
		this.writer = new NoteWriter(this.app, this.settings, this.vaultIndex);

		this.addSettingTab(new BookMetasearchSettingTab(this.app, this));

		this.addCommand({
			id: 'add-book',
			name: 'Search books',
			callback: () => this.openSearchModal(),
		});

		this.addCommand({
			id: 'search-by-isbn',
			name: 'Search books by ISBN',
			callback: () => this.openIsbnSearch(),
		});

		this.addCommand({
			id: 'search-from-current-note',
			name: 'Search books based on current note',
			checkCallback: (checking) => {
				const file = this.app.workspace.getActiveFile();
				if (!file) return false;
				if (!checking) this.openSearchFromCurrentNote(file);
				return true;
			},
		});

		this.addCommand({
			id: 'update-current-note',
			name: 'Update book info in current note',
			checkCallback: (checking) => {
				const file = this.app.workspace.getActiveFile();
				if (!file) return false;
				if (!checking) void this.updateCurrentNote(file);
				return true;
			},
		});

		this.addCommand({
			id: 'open-naver-migration',
			name: 'Open Naver → Aladin migration helper',
			callback: () => this.openMigrationHelper(),
		});

		this.addCommand({
			id: 'insert-citation',
			name: 'Insert book citation at cursor',
			editorCallback: (editor: Editor) => {
				this.openCitationModal(editor);
			},
		});

		this.addCommand({
			id: 'find-where-to-read',
			name: 'Find where to read this book',
			checkCallback: (checking) => {
				const file = this.app.workspace.getActiveFile();
				if (!file || !this.isBookNote(file)) return false;
				if (!checking) {
					new AvailabilityModal(this.app, this.extractQueryFromNote(file)).open();
				}
				return true;
			},
		});

		this.addCommand({
			id: 'check-used-price',
			name: 'Check used-book price (Aladin)',
			checkCallback: (checking) => {
				if (!this.settings.priceCheckEnabled) return false;
				const file = this.app.workspace.getActiveFile();
				if (!file || !this.isBookNote(file)) return false;
				if (!checking) void this.checkUsedPrice(file);
				return true;
			},
		});

		for (const [id, label, status] of [
			['mark-as-wishlist', 'Mark book as wishlist', READING_STATUS.WISHLIST],
			['mark-as-reading', 'Mark book as reading', READING_STATUS.READING],
			['mark-as-read', 'Mark book as read', READING_STATUS.READ],
		] as const) {
			this.addCommand({
				id,
				name: label,
				checkCallback: (checking) => {
					if (!this.settings.readingStatusEnabled) return false;
					const file = this.app.workspace.getActiveFile();
					if (!file || !this.isBookNote(file)) return false;
					if (!checking) void this.markStatus(file, status);
					return true;
				},
			});
		}

		this.app.workspace.onLayoutReady(() => {
			this.vaultIndex.build();
			for (const ref of this.vaultIndex.registerEvents()) {
				this.registerEvent(ref);
			}
			void this.maybeShowMigrationBanner();
		});
	}

	/**
	 * Route a create() call through the duplicate-detection UX. When ISBN
	 * matches an existing note, honor `settings.duplicateAction`; otherwise
	 * just create the note and open it. Callers pass an optional Notice
	 * prefix so ISBN-search and full-search paths surface distinct messages.
	 */
	private async createOrHandleDuplicate(rawBook: Book): Promise<void> {
		const book = await this.enrich(rawBook);
		try {
			const file = await this.writer.create(book);
			if (this.settings.openNoteAfterCreate) {
				await this.app.workspace.getLeaf().openFile(file);
			}
			new Notice(`노트 생성: ${file.path}`);
		} catch (e) {
			if (e instanceof DuplicateBookError) {
				await this.resolveDuplicate(book, e);
				return;
			}
			throw e;
		}
	}

	/**
	 * Give the originating provider one chance to top up the book with fields
	 * its search endpoint omits (YES24 `subTitle` / `pages`). Search results
	 * stay cheap; the extra request happens only for the book actually chosen.
	 */
	private async enrich(book: Book): Promise<Book> {
		const provider = this.registry.get(book.provider);
		if (!provider?.enrich) return book;
		try {
			return await provider.enrich(book);
		} catch {
			return book;
		}
	}

	private async resolveDuplicate(
		book: Book,
		err: DuplicateBookError,
	): Promise<void> {
		const decide = (action: DuplicateAction) => this.applyDuplicateAction(action, book, err.existing);
		switch (this.settings.duplicateAction) {
			case 'open':
				await decide('open');
				return;
			case 'update':
				await decide('update');
				return;
			case 'error':
				new Notice(`이미 존재: ${err.existing.path}`, 8000);
				return;
			case 'ask':
			default:
				new DuplicateModal(this.app, err.existing, book, (action) => {
					void decide(action);
				}).open();
				return;
		}
	}

	private async applyDuplicateAction(
		action: DuplicateAction,
		book: Book,
		existing: TFile,
	): Promise<void> {
		switch (action) {
			case 'open':
				await this.app.workspace.getLeaf().openFile(existing);
				new Notice(`기존 노트 열림: ${existing.path}`);
				return;
			case 'update':
				await this.writer.update(existing, book);
				await this.app.workspace.getLeaf().openFile(existing);
				new Notice(`기존 노트 업데이트: ${existing.path}`);
				return;
			case 'create': {
				// Second-edition or intentional-duplicate escape hatch: skip the
				// ISBN dedup and rely only on path uniqueness.
				const withoutIsbn: Book = { ...book, isbn10: undefined, isbn13: undefined };
				const file = await this.writer.create(withoutIsbn);
				if (this.settings.openNoteAfterCreate) {
					await this.app.workspace.getLeaf().openFile(file);
				}
				new Notice(`중복 무시하고 새 노트 생성: ${file.path}`);
				return;
			}
			case 'cancel':
				return;
		}
	}

	/**
	 * On first load after Naver EOL, surface a one-line Notice pointing to the
	 * migration helper. Suppressed once the user completes or dismisses it.
	 */
	private async maybeShowMigrationBanner(): Promise<void> {
		const anpigon = await detectAnpigon(this.app);
		if (!shouldShowMigrationBanner(anpigon, this.settings)) return;
		new Notice(
			'Book Metasearch: 네이버 도서 API 종료 감지 — Settings → Tools → 이전 도구에서 Aladin으로 전환하세요.',
			10000,
		);
	}

	onunload(): void {}

	/**
	 * Reads key material for a settings field that holds a keychain id.
	 *
	 * Returns `''` both for an unset field and for a secret the user has since
	 * deleted from the keychain, which is what every provider already treats
	 * as "not configured".
	 */
	secret(id: string): string {
		if (!id) return '';
		return this.app.secretStorage.getSecret(id) ?? '';
	}

	async loadSettings(): Promise<void> {
		const loaded = (await this.loadData()) as
			| (Partial<BookMetasearchSettings> &
					Partial<Record<LegacySecretField, unknown>>)
			| null;
		this.settings = { ...DEFAULT_SETTINGS, ...(loaded ?? {}) };
		let dirty = false;
		if (!this.settings.yes24PriorityMigratedAt) {
			this.settings.priorityOrder = migratePriorityOrder(
				this.settings.priorityOrder,
				this.settings.yes24PriorityMigratedAt,
			);
			this.settings.yes24PriorityMigratedAt = new Date().toISOString();
			dirty = true;
		}
		if (!this.settings.secretsMigratedAt) {
			this.migrateSecrets(loaded ?? {});
			this.settings.secretsMigratedAt = new Date().toISOString();
			dirty = true;
		}
		if (dirty) await this.saveSettings();
	}

	/**
	 * Moves pre-1.4.0 plaintext keys into `app.secretStorage` and strips them
	 * from the settings object. One-shot, stamped by `secretsMigratedAt`.
	 *
	 * Deliberately loud. The keychain is local storage keyed to this vault, so
	 * unlike `data.json` it does not travel with a synced vault: a user with a
	 * second machine has to re-enter the key there, and finding that out by
	 * having searches silently stop working would be worse than a Notice.
	 */
	private migrateSecrets(
		loaded: Partial<Record<LegacySecretField, unknown>>,
	): void {
		const plan = planSecretMigration(loaded, this.settings.secretsMigratedAt);
		if (!plan) return;
		for (const { id, value } of plan.writes) {
			this.app.secretStorage.setSecret(id, value);
		}
		Object.assign(this.settings, plan.ids);
		for (const field of plan.clear) {
			delete (this.settings as unknown as Record<string, unknown>)[field];
		}
		if (plan.writes.length === 0) return;
		new Notice(
			`Book Metasearch: API 키 ${plan.writes.length}개를 Obsidian 키체인으로 옮겼습니다. ` +
				'data.json에 있던 평문 사본은 지웠습니다. 키체인은 이 기기에만 저장되므로 ' +
				'다른 기기에서는 설정에서 키를 다시 지정해 주세요.',
			15000,
		);
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}

	/** True when the note looks like a plugin-owned book note. */
	private isBookNote(file: TFile): boolean {
		const fm = this.app.metadataCache.getFileCache(file)?.frontmatter;
		if (!fm) return false;
		if (fm['type'] !== 'reference') return false;
		const tags: unknown = fm['tags'];
		if (Array.isArray(tags)) return tags.includes('book');
		if (typeof tags === 'string') return tags.split(/[\s,]+/).includes('book');
		return false;
	}

	private async markStatus(
		file: TFile,
		status: 'wishlist' | 'reading' | 'read',
	): Promise<void> {
		try {
			await this.writer.setStatus(file, status);
			new Notice(`상태 변경: ${status}`);
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e);
			new Notice(`상태 변경 실패: ${msg}`);
		}
	}

	private async checkUsedPrice(file: TFile): Promise<void> {
		// Checked before the request, not after: a retired key gets HTTP 200
		// with no item, which `searchUsedPrices` cannot tell apart from a book
		// with no used listings. See ALADIN_API_RETIRED_ON.
		if (isAladinApiRetired(new Date())) {
			new Notice(
				`알라딘 오픈 API가 ${ALADIN_API_RETIRED_ON}에 종료되어 중고가를 조회할 수 없습니다.`,
				8000,
			);
			return;
		}
		const fm = this.app.metadataCache.getFileCache(file)?.frontmatter;
		const raw: unknown = fm?.['isbn'];
		if (typeof raw !== 'string' || !raw.trim()) {
			new Notice('현재 노트에 isbn 필드가 없습니다.');
			return;
		}
		try {
			const quotes = await this.aladin.searchUsedPrices(raw);
			if (quotes.length === 0) {
				new Notice('중고 매물 없음');
				return;
			}
			await this.reportPriceQuotes(file, quotes);
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e);
			new Notice(`중고가 조회 실패: ${msg}`);
		}
	}

	private async reportPriceQuotes(
		file: TFile,
		quotes: PriceQuote[],
	): Promise<void> {
		const sorted = [...quotes].sort(
			(a, b) => (a.priceKrw ?? Infinity) - (b.priceKrw ?? Infinity),
		);
		const lowest = sorted[0];
		if (!lowest) return;
		const summary = `Aladin 중고 최저가: ₩${(lowest.priceKrw ?? 0).toLocaleString()} (${lowest.condition})`;

		if (this.settings.priceOutputMode === 'notice-only') {
			new Notice(summary, 8000);
			return;
		}
		// 'section' — append a timestamped row to the note body. Header is
		// only inserted the first time; subsequent checks append rows only.
		const rows = sorted.map((q) => {
			const price = (q.priceKrw ?? 0).toLocaleString();
			const link = q.link ? ` — [보기](${q.link})` : '';
			return `- ${q.fetchedAt.slice(0, 10)} · ${q.provider} · ${q.condition} · ₩${price}${link}`;
		});
		// process() reads and writes atomically. A read-then-modify pair would
		// drop anything the user typed while the price lookup was in flight,
		// and a network round-trip is plenty of time for that.
		await this.app.vault.process(file, (body) => appendPriceWatchRows(body, rows));
		new Notice(summary + ' (노트 하단 Price Watch에 추가됨)', 6000);
	}

	/**
	 * Search-driven citation insertion. Reuses `BookSearchModal` but the pick
	 * callback resolves to an existing vault note (if any) and emits a
	 * wikilink at the current cursor instead of creating a new note.
	 *
	 * `citationOnMissing` decides the fallback when no matching note exists:
	 *   - insert-only : just emit the unresolved wikilink (default, snappy)
	 *   - create-note : create a note via NoteWriter, then link
	 *   - prompt      : ask via Notice+confirm (kept minimal — future modal)
	 */
	openCitationModal(editor: Editor): void {
		new BookSearchModal(
			this.app,
			this.registry,
			this.settings,
			async (book) => {
				const existing = this.vaultIndex.findByIsbn(
					book.isbn13 ?? book.isbn10,
				);
				let targetTitle: string | undefined;
				if (existing) {
					targetTitle = existing.basename;
				} else if (this.settings.citationOnMissing === 'create-note') {
					try {
						const file = await this.writer.create(book);
						targetTitle = file.basename;
					} catch (e) {
						if (!(e instanceof DuplicateBookError)) throw e;
						targetTitle = e.existing.basename;
					}
				}
				const citation = formatCitation(
					book,
					this.settings.citationStyle,
					targetTitle,
				);
				editor.replaceSelection(citation);
			},
		).open();
	}

	openSearchModal(initialQuery = ''): void {
		new BookSearchModal(
			this.app,
			this.registry,
			this.settings,
			async (book) => {
				await this.createOrHandleDuplicate(book);
			},
			initialQuery,
		).open();
	}

	openIsbnSearch(): void {
		new IsbnInputModal(this.app, async (isbn) => {
			try {
				const book = await this.registry.searchByISBN(
					isbn,
					this.settings.priorityOrder,
				);
				if (!book) {
					new Notice(`ISBN ${isbn} 결과 없음`);
					return;
				}
				await this.createOrHandleDuplicate(book);
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e);
				new Notice(`ISBN 검색 실패: ${msg}`);
			}
		}).open();
	}

	openSearchFromCurrentNote(file: TFile): void {
		const query = this.extractQueryFromNote(file);
		if (!query) {
			new Notice('현재 노트에서 검색어를 추출할 수 없습니다.');
			return;
		}
		this.openSearchModal(query);
	}

	async updateCurrentNote(file: TFile): Promise<void> {
		try {
			const cache = this.app.metadataCache.getFileCache(file);
			const fm = cache?.frontmatter ?? {};
			const isbn: string | undefined =
				typeof fm.isbn === 'string' ? fm.isbn.replace(/[^0-9Xx]/g, '') : undefined;
			const title: string | undefined =
				typeof fm.title === 'string' ? fm.title : file.basename;

			let book = null;
			if (isbn && (isbn.length === 10 || isbn.length === 13)) {
				book = await this.registry.searchByISBN(
					isbn,
					this.settings.priorityOrder,
				);
			}
			if (!book && title) {
				const results = await this.registry.sequential(
					title,
					{
						maxResults: 1,
						locale: this.settings.localePreference,
					},
					this.settings.priorityOrder,
				);
				book = results.flatMap((r) => r.books)[0] ?? null;
			}
			if (!book) {
				new Notice('업데이트할 결과를 찾을 수 없습니다.');
				return;
			}
			// The title fallback above goes through `searchByQuery`, whose
			// result is lean — no description, no page count, no table of
			// contents. Without this the refresh would overwrite good fields
			// with the thin ones. (The ISBN branch already hits the detail
			// endpoint, so for it this is a no-op beyond one cached lookup.)
			await this.writer.update(file, await this.enrich(book));
			new Notice(`노트 업데이트 완료: ${file.path}`);
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e);
			new Notice(`업데이트 실패: ${msg}`);
		}
	}

	/**
	 * Extract a search query from the active note. Preference order:
	 *   frontmatter.title → filename (stripped of trailing ' - author').
	 */
	private extractQueryFromNote(file: TFile): string {
		const fm = this.app.metadataCache.getFileCache(file)?.frontmatter;
		if (fm && typeof fm.title === 'string' && fm.title.trim()) {
			return fm.title.trim();
		}
		// 파일명에서 " - 저자" 부분 제거
		return file.basename.replace(/\s-\s[^-]+$/, '').trim();
	}

	async openMigrationHelper(): Promise<void> {
		const anpigon = (await detectAnpigon(this.app)) ?? {};
		new MigrationModal(this.app, {
			settings: this.settings,
			saveSettings: () => this.saveSettings(),
			aladin: this.aladin,
			anpigon,
		}).open();
	}
}
