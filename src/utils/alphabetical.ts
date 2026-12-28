export const compareText = new Intl.Collator('ru', {
	numeric: true,
	sensitivity: 'base',
}).compare

export const compareNames = (a: { name: string }, b: { name: string }) =>
	compareText(a.name, b.name)

export const compareLabels = (a: { label: string }, b: { label: string }) =>
	compareText(a.label, b.label)
