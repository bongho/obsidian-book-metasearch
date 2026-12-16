import { describe, expect, it } from 'vitest';

import { availabilityLinks } from './availability-modal';

describe('availabilityLinks', () => {
	it('encodes the title so it survives as one query value', () => {
		for (const { url } of availabilityLinks('C# & 자료구조?')) {
			const values = [...new URL(url).searchParams.values()];
			expect(values).toEqual(['C# & 자료구조?']);
		}
	});
});
