<script setup lang="ts">
import { computed } from 'vue'
import type { CardTrigger } from '../composables/useResourceCard'
import type { JournalEntry } from '../api-facade/contracts'
import { useMembersStore } from '../stores/membersStore'
import {
	historyEventTitle,
	historyValue,
	otherParticipant,
} from '../utils/historyEvent'
import UiBadge from './ui/UiBadge.vue'

const { entry, showAffected = true } = defineProps<{
	entry: JournalEntry
	card?: CardTrigger
	showAffected?: boolean
}>()
const participant = computed(() => otherParticipant(entry))
const members = useMembersStore()
</script>

<template>
	<span class="summary">
		<span
			class="summary__title"
			:data-card-label="!entry.subjectName || undefined"
			><span v-bind="entry.subjectName ? undefined : card">{{
				historyEventTitle(entry)
			}}</span></span
		>
		<UiBadge
			v-if="entry.actualChangeValue != null"
			class="summary__amount"
			:tone="
				entry.eventKind !== 'point_changed' || !entry.actualChangeValue
					? 'neutral'
					: entry.actualChangeValue > 0
						? 'success'
						: 'danger'
			"
		>
			{{ historyValue(entry, entry.actualChangeValue) }}
		</UiBadge>
		<span v-if="entry.subjectName" class="summary__fact" data-card-label
			><span v-bind="card">{{ entry.subjectName }}</span></span
		>
		<span v-if="entry.receiverLogin" class="summary__fact"
			>Получатель {{ members.nameOf(entry.receiverLogin) }}</span
		>
		<span v-else-if="showAffected && participant" class="summary__fact"
			>Участник {{ members.nameOf(participant) }}</span
		>
	</span>
</template>

<style scoped>
.summary {
	display: grid;
	grid-template-columns: minmax(0, 1fr) auto;
	align-items: center;
	gap: 2px var(--space-2);
	min-width: 0;
	text-align: left;
	overflow-wrap: anywhere;
}
.summary__title {
	font: var(--type-body-sm);
	font-weight: var(--fw-semibold);
	color: var(--text-strong);
}
.summary__amount {
	grid-column: 2;
	grid-row: 1 / span 2;
}
.summary__fact {
	grid-column: 1;
	font: var(--type-caption);
	color: var(--text-muted);
}
</style>
