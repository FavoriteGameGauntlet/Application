import type { JournalEntry } from '../api-facade/contracts'

// The chain is oldest first. A correction starts another branch, even when it targets this event.
export function correctionEvents(chain: JournalEntry[], sourceId: number) {
	const included = new Set<number>()
	return chain.filter(({ id, parent }) => {
		const result =
			parent?.kind === 'cause' &&
			parent.eventId !== undefined &&
			included.has(parent.eventId)
		if (id !== sourceId && !result) return false
		included.add(id)
		return true
	})
}
