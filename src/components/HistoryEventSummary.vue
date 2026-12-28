<script setup lang="ts">
import { computed } from 'vue'
import {
	useResourceCard,
	type CardTrigger,
} from '../composables/useResourceCard'
import type { JournalEntry } from '../api-facade/contracts'
import { useMembersStore } from '../stores/membersStore'
import { historyEventTitle, otherParticipant } from '../utils/historyEvent'
import UiChange from './ui/UiChange.vue'

const { entry, showAffected = true } = defineProps<{
	entry: JournalEntry
	card?: CardTrigger
	showAffected?: boolean
}>()
const participant = computed(() => otherParticipant(entry))
const { previewPlayer } = useResourceCard()
const members = useMembersStore()
</script>

<template>
	<span class="summary">
		<span class="summary__title"
			><span
				:data-card-label="!entry.subjectName || undefined"
				v-bind="entry.subjectName ? undefined : card"
				>{{ historyEventTitle(entry) }}</span
			></span
		>
		<UiChange
			v-if="entry.actualChangeValue != null"
			class="summary__amount"
			:change="entry.actualChangeValue"
		/>
		<span v-if="entry.subjectName" class="summary__fact"
			><span data-card-label v-bind="card">{{ entry.subjectName }}</span></span
		>
		<span v-if="entry.receiverLogin" class="summary__fact"
			>Получатель
			<span v-bind="previewPlayer(entry.receiverLogin)">{{
				members.nameOf(entry.receiverLogin)
			}}</span></span
		>
		<span v-else-if="showAffected && participant" class="summary__fact"
			>Участник
			<span v-bind="previewPlayer(participant)">{{
				members.nameOf(participant)
			}}</span></span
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
