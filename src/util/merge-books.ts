import type { Book } from '../apis/base';

/**
 * One search-result row: the hit to build a note from, plus every provider
 * that returned the same book.
 *
 * `book` is the first hit as its provider sent it. Fields are deliberately not
 * filled in from the other hits: the note credits a single provider, so data
 * borrowed from another would go out under the wrong source.
 */
export interface MergedBook {
	book: Book;
	providerIds: string[];
}

/**
 * Collapse hits for the same book into one row. Input order is priority order,
 * so the first hit of each group is the one that represents it.
 */
export function mergeBooks(books: readonly Book[]): MergedBook[] {
	const groups: Book[][] = [];
	for (const book of books) {
		const group = groups.find((g) => g.some((b) => isSameBook(b, book)));
		if (group) group.push(book);
		else groups.push([book]);
	}
	return groups.flatMap((group) => {
		const [book] = group;
		if (!book) return [];
		return [{ book, providerIds: [...new Set(group.map((b) => b.provider))] }];
	});
}

/**
 * ISBN13 settles it when it matches. When it doesn't, the paper and eBook of
 * one title still carry different ISBNs, so fall back to title, first author
 * and publisher. Two different ISBNs from different years stay apart: that is
 * what a reissue without a marker in its title looks like, and merging it
 * would hide an edition the user may want.
 */
function isSameBook(a: Book, b: Book): boolean {
	if (a.isbn13 && a.isbn13 === b.isbn13) return true;

	const title = normalize(a.title);
	if (!title || title !== normalize(b.title)) return false;
	if (normalize(a.authors[0]) !== normalize(b.authors[0])) return false;
	if (differs(normalizePublisher(a.publisher), normalizePublisher(b.publisher))) {
		return false;
	}
	const bothIdentified = Boolean(a.isbn13 && b.isbn13);
	return !(bothIdentified && differs(a.publishYear, b.publishYear));
}

/** True only when both sides have a value and the values disagree. */
function differs(a: string | undefined, b: string | undefined): boolean {
	return Boolean(a && b && a !== b);
}

/**
 * Drops spacing and punctuation but keeps the words inside brackets, so
 * "(개정판)" or a volume number still tells two titles apart.
 */
function normalize(s: string | undefined): string {
	return (s ?? '')
		.normalize('NFKC')
		.toLowerCase()
		.replace(/[^\p{L}\p{N}+#]/gu, '');
}

function normalizePublisher(s: string | undefined): string {
	return normalize(s?.normalize('NFKC').replace(/\(주\)|주식회사/g, ''));
}
