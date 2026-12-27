<script setup lang="ts">
import { usePageState } from '../../composables/usePageState'
import { computed, nextTick, ref, watch, useTemplateRef } from 'vue'
import { useRoute } from 'vue-router'
import type { JournalEntry, JournalQuery } from '../../api-facade/contracts'
import HistoryFeed from '../../components/HistoryFeed.vue'
import { useJournalStore } from '../../stores/journalStore'
import { useToastStore } from '../../stores/toastStore'
import UiButton from '../../components/ui/UiButton.vue'
import UiPageHeader from '../../components/ui/UiPageHeader.vue'
import UiTableHeader from '../../components/ui/UiTableHeader.vue'
import { useJournalPages } from '../../composables/useJournalPages'
import { interfacePages } from '../../interface/application'
import { useResourcesStore } from '../../stores/resourcesStore'
import HistoryChain from './components/HistoryChain.vue'
import HistoryFilters from './components/HistoryFilters.vue'
import historyHeaderUrl from './history-header.svg?no-inline'

const location = interfacePages.history
const route = useRoute()
const user = computed(() =>
	typeof route.query.user === 'string' ? route.query.user : undefined,
)
const query = ref<JournalQuery | null>(null)
const depth = usePageState('depth', 1)
const selectedId = usePageState<number>('selected')
const feedPosition = usePageState('scroll:feed', { top: 0, left: 0 })
const { entries, cursor, pending, ended, failed, more, retry } =
	useJournalPages(() => query.value, depth)
const selected = ref<JournalEntry>()
watch(selected, (entry) => {
	selectedId.value = entry?.id
})
const journal = useJournalStore()
const toast = useToastStore()
const requested = Number(route.query.event)
if (Number.isSafeInteger(requested) && requested > 0)
	selectedId.value = requested
watch([pending, failed], async ([busy, error], _, onCleanup) => {
	const id = selectedId.value
	if (busy || error || selected.value || id == null) return
	const inFeed = entries.value.find((e) => e.id === id)
	if (inFeed) {
		selected.value = inFeed
		if (id === requested) {
			await nextTick()
			feed.value?.el
				?.querySelector(`[data-event="${id}"]`)
				?.scrollIntoView({ block: 'nearest' })
		}
		return
	}
	// A chain can contain an event outside the current feed filters or pages.
	let active = true
	onCleanup(() => {
		active = false
	})
	try {
		const event = await journal.get(id)
		if (active && selectedId.value === id) selected.value = event
	} catch (e) {
		if (active && selectedId.value === id) {
			selectedId.value = undefined
			toast.error(e)
		}
	}
})
const resources = useResourcesStore()
watch(
	() => resources.visiblePointIds,
	(current, previous) => {
		const entry = selected.value
		if (
			entry?.eventKind === 'point_changed' &&
			entry.subjectId !== undefined &&
			previous.has(entry.subjectId) &&
			!current.has(entry.subjectId)
		)
			selected.value = undefined
	},
)
const feed = useTemplateRef<InstanceType<typeof HistoryFeed>>('feed')
let trigger: HTMLButtonElement | null = null
function filter(value: JournalQuery) {
	if (query.value || user.value) {
		depth.value = 1
		selectedId.value = undefined
		feedPosition.value.top = 0
	}
	query.value = value
	selected.value = undefined
	trigger = null
	feed.value?.el?.scrollTo({ top: 0 })
}
function select(entry: JournalEntry, event: MouseEvent) {
	selected.value = entry
	trigger = event.currentTarget as HTMLButtonElement
}
async function close() {
	const id = selected.value?.id
	selected.value = undefined
	await nextTick()
	const button = trigger?.isConnected
		? trigger
		: feed.value?.el?.querySelector<HTMLButtonElement>(`[data-event="${id}"]`)
	button?.focus({ preventScroll: true })
}
</script>
<template>
	<div class="history">
		<UiPageHeader :location :motif="`${historyHeaderUrl}#history-header`" />
		<HistoryFilters :user @change="filter" />
		<div class="history__panels" :class="{ 'history__panels--open': selected }">
			<section class="feed" :aria-label="location.children.feed.label">
				<UiTableHeader
					:title="location.children.feed.label"
					:count="entries.length"
					count-label="Количество событий"
				/>
				<HistoryFeed
					ref="feed"
					remember="feed"
					:entries
					:selected
					:pending="!!pending"
					@select="select"
				>
					<div
						v-if="failed || pending || cursor || (ended && !entries.length)"
						class="feed__status"
						role="status"
					>
						<template v-if="failed"
							>Не удалось загрузить историю<UiButton
								variant="outline"
								size="sm"
								@click="retry"
								>Повторить загрузку</UiButton
							></template
						>
						<template v-else-if="pending">Загрузка событий…</template>
						<UiButton v-else-if="cursor" variant="outline" @click="more"
							>Показать ещё</UiButton
						>
						<template v-else-if="query">Событий по этим фильтрам нет</template>
					</div>
				</HistoryFeed>
			</section>
			<HistoryChain
				v-if="selected"
				:entry="selected"
				@select="selected = $event"
				@close="close"
			/>
		</div>
	</div>
</template>
<style scoped>
.history {
	container-type: inline-size;
	display: flex;
	flex-direction: column;
	gap: var(--space-4);
	height: calc(100dvh - var(--topbar-h) - 2 * var(--space-6));
	min-height: 420px;
}
.history__panels {
	flex: 1;
	min-height: 0;
	display: grid;
	gap: var(--space-4);
	grid-template-columns: minmax(0, 1fr);
	grid-template-rows: minmax(0, 1fr);
}
.history__panels--open {
	grid-template-columns: minmax(0, 1.83fr) minmax(270px, 1fr);
}
.feed {
	display: flex;
	flex-direction: column;
	min-width: 0;
	min-height: 0;
	overflow: hidden;
	background: var(--surface-card);
	border: 1px solid var(--border-subtle);
	border-radius: var(--radius-lg);
}
.feed__status {
	display: flex;
	flex-wrap: wrap;
	gap: var(--space-3);
	align-items: center;
	justify-content: center;
	padding: var(--space-5);
	font: var(--type-body-sm);
	color: var(--text-muted);
}
@container (max-width: 720px) {
	.history__panels--open {
		grid-template-columns: 1fr;
		grid-template-rows: minmax(180px, 1fr) minmax(180px, 1fr);
	}
}
</style>
