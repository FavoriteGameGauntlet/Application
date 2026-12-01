import type { Condition } from '../api-facade/contracts'

export const conditionComparisons: Record<
	Condition['comparison'],
	{ label: string; symbol: string }
> = {
	gt: { label: 'Больше', symbol: '>' },
	gte: { label: 'Не меньше', symbol: '≥' },
	lt: { label: 'Меньше', symbol: '<' },
	lte: { label: 'Не больше', symbol: '≤' },
	eq: { label: 'Равно', symbol: '=' },
	ne: { label: 'Не равно', symbol: '≠' },
}
