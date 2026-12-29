export const commentMaxLength = 2000

export const characterCount = (value: string) => [...value].length

/** DOM caret offsets use UTF-16. The API counts Unicode code points. */
export function limitTextInput(
	value: string,
	caret: number,
	limit: number,
	previous = '',
) {
	if (value.length <= limit) return
	// Descriptions saved before the client limit may need several edits to shorten.
	const capacity =
		previous.length > limit ? Math.max(limit, characterCount(previous)) : limit
	if (characterCount(value) <= capacity) return

	const suffix = [...value.slice(caret)].slice(0, capacity)
	const prefix = [...value.slice(0, caret)]
		.slice(0, capacity - suffix.length)
		.join('')
	return { value: prefix + suffix.join(''), caret: prefix.length }
}

// Capture the committed edit before v-model reads it, including the final IME input.
export function enforceTextLimit(
	event: Event,
	previous: string,
	limit?: number,
) {
	if (limit === undefined || (event as InputEvent).isComposing) return
	const el = event.currentTarget as HTMLInputElement | HTMLTextAreaElement
	const edit = limitTextInput(
		el.value,
		el.selectionStart ?? el.value.length,
		limit,
		previous,
	)
	if (!edit) return
	el.value = edit.value
	el.setSelectionRange(edit.caret, edit.caret)
}
