import type { Temporal } from '@js-temporal/polyfill'
import { computed, onScopeDispose, ref, watch, type Ref } from 'vue'
import type { JournalEntry, JournalQuery } from '../api-facade/contracts'
import { useJournalStore } from '../stores/journalStore'
import { useResourcesStore } from '../stores/resourcesStore'
import { useToastStore } from '../stores/toastStore'
import { periodStart } from '../utils/calendar'

type PageFilters = Omit<JournalQuery, 'cursor'> & {
	period?: Temporal.DurationLike
}

export const useJournalPages = (
	getFilters: () => PageFilters | null,
	depth: Ref<number>,
) => {
	let loaded = 0
	const journalStore = useJournalStore()
	const resources = useResourcesStore()
	const toast = useToastStore()
	const filters = computed(getFilters)
	const entries = ref<JournalEntry[]>([])
	const cursor = ref<string>()
	const pending = ref<'first' | 'more'>()
	const failed = ref(false)
	const ended = computed(() => !pending.value && !failed.value && !cursor.value)

	let query: JournalQuery
	let generation = 0

	const load = async (kind: 'first' | 'more'): Promise<void> => {
		const own = generation
		pending.value = kind
		failed.value = false

		try {
			const page = await journalStore.fetch({ ...query, cursor: cursor.value })

			if (own !== generation) return

			entries.value =
				kind === 'first' ? page.items : [...entries.value, ...page.items]
			cursor.value = page.nextCursor
			loaded++
			// Follow fresh cursors up to the number of pages opened on the previous visit.
			if (cursor.value && loaded < depth.value) return await load('more')
			depth.value = loaded
		} catch (e) {
			if (own !== generation) return

			failed.value = true
			toast.error(e)
		} finally {
			if (own === generation) pending.value = undefined
		}
	}

	const more = () => {
		if (!pending.value && cursor.value) return load('more')
	}

	const retry = () => {
		if (!pending.value && failed.value)
			return load(cursor.value ? 'more' : 'first')
	}

	watch(
		[filters, () => journalStore.revision, () => resources.visiblePointIds],
		([current, , ids], [previous, , oldIds]) => {
			generation++
			loaded = 0
			cursor.value = undefined
			if (current !== previous || ids !== oldIds) entries.value = []

			if (!current) {
				pending.value = undefined
				failed.value = false
				return
			}
			const { period, ...selection } = current
			// The period stays fixed while the pages of this query are read.
			query = period ? { ...selection, from: periodStart(period) } : selection
			void load('first')
		},
		{ immediate: true },
	)

	onScopeDispose(() => {
		generation++
	})

	return { entries, cursor, pending, failed, ended, more, retry }
}
