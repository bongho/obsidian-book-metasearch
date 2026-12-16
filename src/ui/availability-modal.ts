import { App, SuggestModal } from 'obsidian';

export interface AvailabilityLink {
	name: string;
	desc: string;
	url: string;
}

/**
 * Search pages that show where a book can be read on a subscription.
 *
 * Links only. The plugin does not request or parse these pages itself: none of
 * them offers an API for it, and the reader sees the answer on opening one.
 */
export function availabilityLinks(title: string): AvailabilityLink[] {
	const q = encodeURIComponent(title);
	return [
		{
			name: '구독 서비스 한 번에 검색 (웹러브 북스)',
			desc: '밀리의서재, 크레마클럽, 리디, 교보 sam, 윌라 등',
			url: `https://ebook.okbari.net/search-beta?q=${q}`,
		},
		{
			name: '크레마클럽',
			desc: '크레마클럽에서 직접 검색',
			url: `https://cremaclub.yes24.com/BookClub/Search?query=${q}`,
		},
	];
}

export class AvailabilityModal extends SuggestModal<AvailabilityLink> {
	constructor(
		app: App,
		private readonly title: string,
	) {
		super(app);
		this.setPlaceholder(`「${title}」 읽을 수 있는 곳`);
	}

	getSuggestions(query: string): AvailabilityLink[] {
		const q = query.trim().toLowerCase();
		return availabilityLinks(this.title).filter((l) =>
			`${l.name} ${l.desc}`.toLowerCase().includes(q),
		);
	}

	renderSuggestion(link: AvailabilityLink, el: HTMLElement): void {
		el.createDiv({ text: link.name });
		el.createEl('small', { text: link.desc });
	}

	onChooseSuggestion(link: AvailabilityLink): void {
		window.open(link.url);
	}
}
