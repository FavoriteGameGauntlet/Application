<script setup lang="ts">
import { usePageState } from '../../composables/usePageState'
import { useResourceCard, historyCard } from '../../composables/useResourceCard'
import { computed, nextTick, ref, watch, useTemplateRef } from 'vue'
import { useRoute } from 'vue-router'
import type { JournalEntry, JournalQuery } from '../../api-facade/contracts'
import HistoryEventSummary from '../../components/HistoryEventSummary.vue'
import UiButton from '../../components/ui/UiButton.vue'
import UiIcon from '../../components/ui/UiIcon.vue'
import UiPageHeader from '../../components/ui/UiPageHeader.vue'
import UiScrollArea from '../../components/ui/UiScrollArea.vue'
import UiTableHeader from '../../components/ui/UiTableHeader.vue'
import UiUserAvatar from '../../components/ui/UiUserAvatar.vue'
import { useJournalPages } from '../../composables/useJournalPages'
import { interfacePages } from '../../interface/application'
import { useResourcesStore } from '../../stores/resourcesStore'
import { useMembersStore } from '../../stores/membersStore'
import { dayOf, formatHistoryDay, timeOf } from '../../utils/calendar'
import HistoryChain from './components/HistoryChain.vue'
import HistoryFilters from './components/HistoryFilters.vue'
import historyHeaderUrl from './history-header.svg?no-inline'

const { previewLabel } = useResourceCard()

const location = interfacePages.history
const members = useMembersStore()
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
watch([pending, failed], ([busy, error]) => {
	if (busy || error || selected.value || selectedId.value == null) return
	selected.value = entries.value.find((e) => e.id === selectedId.value)
	if (!selected.value) selectedId.value = undefined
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
const feed = useTemplateRef<InstanceType<typeof UiScrollArea>>('feed')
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
const days = computed(() => {
	const result: { day: string; rows: JournalEntry[] }[] = []
	for (const event of entries.value) {
		const day = dayOf(event.createdDate)
		let group = result.at(-1)
		if (group?.day !== day) {
			group = { day, rows: [] }
			result.push(group)
		}
		group.rows.push(event)
	}
	return result
})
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
				<div class="feed__columns" aria-hidden="true">
					<span>Время</span><span>Инициатор</span><span>Событие</span>
				</div>
				<UiScrollArea
					ref="feed"
					remember="feed"
					class="feed__scroll"
					:aria-busy="!!pending"
				>
					<template v-for="group in days" :key="group.day">
						<h3 class="feed__day">
							<UiIcon name="calendar" :size="14" />{{
								formatHistoryDay(group.day)
							}}
						</h3>
						<button
							v-for="event in group.rows"
							:key="event.id"
							class="feed__row"
							v-bind="previewLabel(historyCard(event))"
							type="button"
							:data-event="event.id"
							:aria-pressed="selected?.id === event.id"
							@click="select(event, $event)"
						>
							<time :datetime="event.createdDate">{{
								timeOf(event.createdDate)
							}}</time>
							<span class="feed__player"
								><UiUserAvatar
									:name="members.nameOf(event.actorLogin)"
									:color="members.colorOf(event.actorLogin)"
									:src="members.avatarOf(event.actorLogin)"
									:size="24"
								/><span>{{ members.nameOf(event.actorLogin) }}</span></span
							>
							<HistoryEventSummary :entry="event" />
						</button>
					</template>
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
				</UiScrollArea>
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
h3 {
	margin: 0;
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
.feed__columns,
.feed__row {
	display: grid;
	grid-template-columns: 52px minmax(68px, 0.9fr) minmax(0, 2fr);
	gap: var(--space-2);
	align-items: center;
	padding: var(--space-3) var(--space-4);
}
.feed__columns,
.feed__day {
	text-transform: uppercase;
	font: var(--type-label);
	letter-spacing: var(--tracking-label);
	color: var(--text-muted);
	background: var(--surface-sunken);
}
.feed__day {
	display: flex;
	align-items: center;
	gap: var(--space-2);
	padding: var(--space-2) var(--space-4);
	border-block: 1px solid var(--border-subtle);
}
.feed__row {
	width: 100%;
	min-height: 62px;
	font: var(--type-body-sm);
	color: var(--text-body);
	text-align: left;
	background: transparent;
	border: 0;
	border-bottom: 1px solid var(--border-subtle);
	cursor: pointer;
}
.feed__row:hover,
.feed__row[aria-pressed='true'] {
	background: var(--surface-sunken);
}
.feed__row[aria-pressed='true'] {
	box-shadow: inset 3px 0 var(--accent);
}
.feed__row:focus-visible {
	outline-offset: -3px;
}
.feed__row time {
	font: var(--type-mono);
	color: var(--text-muted);
}
.feed__player {
	display: flex;
	align-items: center;
	gap: var(--space-2);
	min-width: 0;
	overflow-wrap: anywhere;
}
.feed__scroll {
	flex: 1;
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
