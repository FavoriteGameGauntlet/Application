/** DOM caret offsets use UTF-16. The API counts Unicode code points. */
export function limitTextInput(value: string, caret: number, limit: number) {
	if (value.length <= limit || [...value].length <= limit) return

	const suffix = [...value.slice(caret)].slice(0, limit)
	const prefix = [...value.slice(0, caret)]
		.slice(0, limit - suffix.length)
		.join('')
	return { value: prefix + suffix.join(''), caret: prefix.length }
}
