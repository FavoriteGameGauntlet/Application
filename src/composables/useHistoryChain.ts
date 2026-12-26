import { ref, watch } from 'vue'
import type { JournalEntry } from '../api-facade/contracts'
import { useJournalStore } from '../stores/journalStore'
import { useResourcesStore } from '../stores/resourcesStore'
import { useToastStore } from '../stores/toastStore'

export function useHistoryChain(source: () => number | undefined) {
	const journal = useJournalStore()
	const resources = useResourcesStore()
	const toast = useToastStore()
	const chain = ref<JournalEntry[]>([])
	const pending = ref(false)
	const failed = ref(false)
	const attempt = ref(0)
	watch(
		[source, attempt, () => journal.revision, () => resources.visiblePointIds],
		async ([id], _, onCleanup) => {
			let active = true
			onCleanup(() => {
				active = false
			})
			chain.value = []
			pending.value = id !== undefined
			failed.value = false
			if (id === undefined) return
			try {
				const events = await journal.chain(id)
				if (active) chain.value = events
			} catch (e) {
				if (active) {
					failed.value = true
					toast.error(e)
				}
			} finally {
				if (active) pending.value = false
			}
		},
		{ immediate: true },
	)
	return { chain, pending, failed, retry: () => attempt.value++ }
}
