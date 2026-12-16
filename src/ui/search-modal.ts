import { App, Notice, SuggestModal } from 'obsidian';

import type { Book, SearchOptions } from '../apis/base';
import type { ProviderRegistry, ProviderResult } from '../apis/registry';
import type { BookMetasearchSettings } from '../settings';
import { mergeBooks, type MergedBook } from '../util/merge-books';

export type BookPickHandler = (book: Book) => void | Promise<void>;

/**
 * Debounced fuzzy search modal — one query at a time, 200ms coalesce, in-memory
 * cache keyed by exact query string.
 *
 * S2: honors `settings.searchStrategy` ('sequential' vs 'fanout') and
 * `settings.showCoverInSearch` for thumbnails.
 */
export class BookSearchModal extends SuggestModal<MergedBook> {
	private readonly cache = new Map<string, MergedBook[]>();
	private pendingTimer: number | null = null;
	private inflightQuery = '';

	constructor(
		app: App,
		private readonly registry: ProviderRegistry,
		private readonly settings: BookMetasearchSettings,
		private readonly onPick: BookPickHandler,
		private readonly initialQuery: string = '',
	) {
		super(app);
		this.setPlaceholder('책 제목 또는 저자를 입력하세요');
		this.setInstructions([
			{ command: '↑↓', purpose: '이동' },
			{ command: '↵', purpose: '노트 생성' },
			{ command: 'esc', purpose: '취소' },
		]);
	}

	onOpen(): void {
		void super.onOpen();
		if (this.initialQuery) {
			this.inputEl.value = this.initialQuery;
			this.inputEl.dispatchEvent(new Event('input'));
		}
	}

	async getSuggestions(query: string): Promise<MergedBook[]> {
		const trimmed = query.trim();
		if (trimmed.length < 2) return [];

		const cached = this.cache.get(trimmed);
		if (cached) return cached;

		this.inflightQuery = trimmed;
		await this.debounce(200);
		if (this.inflightQuery !== trimmed) return [];

		try {
			const opts: SearchOptions = {
				maxResults: 20,
				locale: this.settings.localePreference,
			};

			const results =
				this.settings.searchStrategy === 'fanout'
					? await this.registry.fanout(trimmed, opts, this.settings.priorityOrder)
					: await this.registry.sequential(
							trimmed,
							opts,
							this.settings.priorityOrder,
						);
			const books = mergeBooks(results.flatMap((r) => r.books));
			// Both strategies catch each provider's failure so one dead provider
			// cannot sink the search. The cost is that a search failing everywhere
			// looks exactly like a book nobody stocks.
			if (books.length === 0) reportFailures(results);
			this.cache.set(trimmed, books);
			return books;
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e);
			console.error('[book-metasearch] search failed', e);
			new Notice(`검색 실패: ${msg}`);
			return [];
		}
	}

	renderSuggestion({ book, providerIds }: MergedBook, el: HTMLElement): void {
		el.addClass('bm-suggestion');

		if (this.settings.showCoverInSearch && book.coverUrl) {
			const img = el.createEl('img', { cls: 'bm-cover' });
			img.src = book.coverUrl;
			img.alt = '';
			img.loading = 'lazy';
		}

		const body = el.createDiv({ cls: 'bm-body' });

		const titleLine = body.createDiv({ cls: 'bm-title' });
		titleLine.setText(book.title);
		if (book.subtitle) {
			titleLine.createSpan({
				text: ` — ${book.subtitle}`,
				cls: 'bm-subtitle',
			});
		}

		const meta = body.createDiv({ cls: 'bm-meta' });
		// The provider's own `displayName`, not the raw id. This line is the
		// source credit for a screen showing book data, which YES24's Open API
		// FAQ makes a condition of use — "yes24" reads as a slug, "YES24" is
		// the brand. Falls back to the id if a provider somehow isn't
		// registered, so the source is never blank.
		const source = providerIds
			.map((id) => this.registry.get(id)?.displayName ?? id)
			.join(', ');
		const parts = [
			book.authors.join(', '),
			book.publisher,
			book.publishYear,
			source,
		].filter(Boolean);
		meta.setText(parts.join(' · '));

		if (book.isbn13) {
			body.createDiv({ text: `ISBN ${book.isbn13}`, cls: 'bm-isbn' });
		}
	}

	onChooseSuggestion({ book }: MergedBook): void {
		void (async () => {
			try {
				await this.onPick(book);
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e);
				new Notice(`노트 생성 실패: ${msg}`);
			}
		})();
	}

	onClose(): void {
		if (this.pendingTimer !== null) {
			window.clearTimeout(this.pendingTimer);
			this.pendingTimer = null;
		}
		super.onClose();
	}

	private debounce(ms: number): Promise<void> {
		return new Promise((resolve) => {
			if (this.pendingTimer !== null) {
				window.clearTimeout(this.pendingTimer);
			}
			this.pendingTimer = window.setTimeout(() => {
				this.pendingTimer = null;
				resolve();
			}, ms);
		});
	}
}

/**
 * Says which providers failed, but only once a fanout search has nothing to
 * show. A partial failure still produced results, so naming it there would be
 * noise over a list the user can already read.
 */
function reportFailures(results: readonly ProviderResult[]): void {
	const failed = results.filter((r) => r.error);
	const first = failed[0];
	if (!first) return;
	for (const r of failed) {
		console.warn(`[book-metasearch] ${r.providerId} failed`, r.error);
	}
	const names = failed.map((r) => r.providerId).join(', ');
	new Notice(`검색 실패 (${names}): ${first.error ?? ''}`);
}
