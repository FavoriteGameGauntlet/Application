export function withAll(
	label: string,
	options: { value: string; label: string }[],
) {
	return [{ value: '', label }, ...options]
}

export const choices = (...pairs: string[][]) =>
	withAll(
		'Все',
		pairs.map(([value, label]) => ({ value, label })),
	)
