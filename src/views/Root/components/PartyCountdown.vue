<script setup lang="ts">
import { computed } from 'vue'
import { formatClock } from '../../../utils/format'
import { plural } from '../../../utils/plural'

const { seconds, compact = false } = defineProps<{
	seconds: number
	compact?: boolean
}>()
const day = 86_400
const days = computed(() => Math.floor(seconds / day))
const units: [string, string, string] = ['день', 'дня', 'дней']
const time = computed(() => formatClock(seconds % day))
</script>

<template>
	<span
		class="countdown"
		:class="{ 'countdown--compact': compact }"
		role="timer"
		aria-label="До старта"
	>
		<span v-if="days" class="countdown__days">
			<span>{{ days }}</span
			>{{ ' ' }}
			<span class="countdown__unit">{{ plural(days, units) }}</span>
		</span>
		<span
			v-if="!days || (!compact && seconds !== day)"
			:class="{ countdown__rest: days > 0 }"
			>{{ time }}</span
		>
	</span>
</template>

<style scoped>
.countdown {
	display: inline-flex;
	flex-direction: column;
	align-items: center;
	gap: 5px;
	font-variant-numeric: tabular-nums;
	white-space: nowrap;
}
.countdown__days {
	display: inline-flex;
	align-items: baseline;
	gap: 0.1em;
}
.countdown__unit {
	font: 700 0.52em / var(--lh-snug) var(--font-display);
}
.countdown--compact .countdown__unit {
	font: inherit;
}
.countdown__rest {
	font-size: max(var(--fs-13), 0.4em);
	line-height: var(--lh-snug);
	color: var(--text-strong);
}
</style>
