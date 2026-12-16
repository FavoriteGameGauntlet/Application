import { plural } from './plural.ts'
import { forms } from './quantityForms.ts'

type Phrase = keyof typeof forms.nominative

/** For counters that render the number and its label separately. */
export const quantityUnit = (count: number, phrase: Phrase) =>
	plural(count, forms.nominative[phrase])

type QuantityPhrase =
	| [phrase: Phrase]
	| [phrase: keyof typeof forms.genitive, grammaticalCase: 'genitive']
	| [phrase: keyof typeof forms.accusative, grammaticalCase: 'accusative']

export function quantity(
	count: number,
	...[phrase, grammaticalCase]: QuantityPhrase
) {
	const variants =
		grammaticalCase === 'genitive'
			? forms.genitive[phrase]
			: grammaticalCase === 'accusative'
				? forms.accusative[phrase]
				: forms.nominative[phrase]
	return `${count} ${plural(count, variants)}`
}
