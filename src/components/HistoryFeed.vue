<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import type { JournalEntry } from '../api-facade/contracts'
import { useResourceCard, historyCard } from '../composables/useResourceCard'
import HistoryEventSummary from './HistoryEventSummary.vue'
import UiIcon from './ui/UiIcon.vue'
import UiScrollArea from './ui/UiScrollArea.vue'
import UiUserAvatar from './ui/UiUserAvatar.vue'
import { useMembersStore } from '../stores/membersStore'
import { dayOf, formatHistoryDay, timeOf } from '../utils/calendar'
const { previewLabel, previewPlayer } = useResourceCard()
const members = useMembersStore()
const { entries } = defineProps<{
	entries: JournalEntry[]
	selected?: JournalEntry
	remember?: string
	pending?: boolean
}>()
const emit = defineEmits<{ select: [entry: JournalEntry, event: MouseEvent] }>()
const feed = useTemplateRef<InstanceType<typeof UiScrollArea>>('feed')
defineExpose({ el: computed(() => feed.value?.el) })
const days = computed(() => {
	const result: { day: string; rows: JournalEntry[] }[] = []
	for (const event of entries) {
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
	<div class="feed__columns" aria-hidden="true">
		<span>Время</span><span>Инициатор</span><span>Событие</span>
	</div>
	<UiScrollArea
		ref="feed"
		:remember
		class="feed__scroll"
		:aria-busy="!!pending"
	>
		<template v-for="group in days" :key="group.day">
			<h3 class="feed__day">
				<UiIcon name="calendar" :size="14" />{{ formatHistoryDay(group.day) }}
			</h3>
			<button
				v-for="event in group.rows"
				:key="event.id"
				class="feed__row"
				v-bind="previewLabel(historyCard(event))"
				type="button"
				:data-event="event.id"
				:aria-pressed="selected?.id === event.id"
				@click="emit('select', event, $event)"
			>
				<time :datetime="event.createdDate">{{
					timeOf(event.createdDate)
				}}</time>
				<span class="feed__player" v-bind="previewPlayer(event.actorLogin)"
					><UiUserAvatar
						title=""
						:name="members.nameOf(event.actorLogin)"
						:color="members.colorOf(event.actorLogin)"
						:src="members.avatarOf(event.actorLogin)"
						:size="24"
					/><span
						:data-card-label="
							members.byLogin.has(event.actorLogin) || undefined
						"
						>{{ members.nameOf(event.actorLogin) }}</span
					></span
				>
				<HistoryEventSummary :entry="event" />
			</button>
		</template>
		<slot />
	</UiScrollArea>
</template>
<style scoped>
.feed__day {
	margin: 0;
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
</style>
