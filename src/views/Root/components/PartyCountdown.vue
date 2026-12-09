<script setup lang="ts">
import { computed } from 'vue'
import { formatClock } from '../../../utils/format'

const { seconds } = defineProps<{ seconds: number }>()
const secondsPerDay = 86_400
const days = computed(() => Math.floor(seconds / secondsPerDay))
const time = computed(() => formatClock(seconds % secondsPerDay))
</script>

<template>
	<span class="countdown" role="timer" aria-label="До старта">
		<span v-if="days" class="countdown__days">{{ days }} д.</span>
		<span
			v-if="seconds !== secondsPerDay"
			:class="{ countdown__rest: days > 0 }"
			>{{ time }}</span
		>
	</span>
</template>

<style scoped>
.countdown {
	display: inline-flex;
	align-items: baseline;
	gap: 0.28em;
	white-space: nowrap;
	font-variant-numeric: tabular-nums;
}

.countdown__rest {
	font-size: max(var(--fs-13), 0.4em);
}
</style>
