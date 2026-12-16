import { describe, expect, it } from 'vitest';

import type { Book } from '../apis/base';
import { mergeBooks } from './merge-books';

function hit(provider: string, over: Partial<Book> = {}): Book {
	return {
		title: '불편한 편의점',
		authors: ['김호연'],
		publisher: '나무옆의자',
		provider,
		...over,
	};
}

describe('mergeBooks', () => {
	it('merges hits sharing an ISBN13 and lists every provider once', () => {
		const first = hit('yes24', { isbn13: '9791161571188' });
		const merged = mergeBooks([
			first,
			hit('kakao', { isbn13: '9791161571188', title: '불편한 편의점 (큰글자)' }),
			hit('kakao', { isbn13: '9791161571188' }),
		]);

		expect(merged).toEqual([{ book: first, providerIds: ['yes24', 'kakao'] }]);
	});

	it('merges when one side has no ISBN or spells the publisher differently', () => {
		const merged = mergeBooks([
			hit('yes24', { isbn13: '9791161571188' }),
			hit('kakao', { title: '불편한편의점', publisher: '(주)나무옆의자' }),
		]);

		expect(merged.map((m) => m.providerIds)).toEqual([['yes24', 'kakao']]);
	});

	it('merges a paper and eBook ISBN from the same year', () => {
		const merged = mergeBooks([
			hit('yes24', { isbn13: '9791161571188', publishYear: '2021' }),
			hit('kakao', { isbn13: '9791161571195', publishYear: '2021' }),
		]);

		expect(merged).toHaveLength(1);
	});

	it.each([
		['volume', { title: '불편한 편의점 2' }],
		['edition marker', { title: '불편한 편의점 (개정판)' }],
		['author', { authors: ['렛베일북스 편집부'] }],
		['publisher', { publisher: '다른출판사' }],
		['reissue year', { isbn13: '9791161571195', publishYear: '2025' }],
	])('keeps books apart when the %s differs', (_label, over) => {
		const merged = mergeBooks([
			hit('yes24', { isbn13: '9791161571188', publishYear: '2021' }),
			hit('kakao', over),
		]);

		expect(merged).toHaveLength(2);
	});
});
