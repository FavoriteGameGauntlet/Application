import type {
	Condition,
	PointComparison,
	PointModifierRow,
	PointType,
} from '../api-facade/contracts'

export const conditionComparisons: Record<
	PointComparison,
	{ label: string; symbol: string }
> = {
	gt: { label: 'Больше', symbol: '>' },
	gte: { label: 'Не меньше', symbol: '≥' },
	lt: { label: 'Меньше', symbol: '<' },
	lte: { label: 'Не больше', symbol: '≤' },
	eq: { label: 'Равно', symbol: '=' },
	ne: { label: 'Не равно', symbol: '≠' },
}

export const modifiesPoint = (
	modifiers: PointModifierRow[] | undefined,
	pointTypeId: number,
) => modifiers?.some((m) => m.pointTypeId === pointTypeId) ?? false

export const grantModifierConflict = (
	modifiers: PointModifierRow[] | undefined,
	conditions: Condition[],
	points: PointType[],
) => {
	const condition = conditions.find(
		(c) => c.kind === 'points' && modifiesPoint(modifiers, c.pointTypeId),
	)
	if (!condition) return undefined
	const point = points.find((p) => p.id === condition.pointTypeId)
	return point
		? `Очки «${point.name}» используются в условии «${condition.name}»`
		: `Тип очков №${condition.pointTypeId} используется в условии «${condition.name}»`
}
