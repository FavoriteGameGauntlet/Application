<script setup lang="ts">
import { computed } from 'vue'
import { useTimerStore } from '../stores/timerStore'

const { large } = defineProps<{ large?: boolean }>()
const timer = useTimerStore()
const size = computed(() => (large ? 176 : 44))
const progress = computed(() =>
	timer.goal > 0 ? Math.min(100, (100 * timer.elapsed) / timer.goal) : 0,
)
</script>
<template>
	<svg
		:width="size"
		:height="size"
		aria-hidden="true"
		fill="none"
		:stroke-width="large ? 12 : 6"
	>
		<circle
			cx="50%"
			cy="50%"
			:r="large ? 80 : 18"
			stroke="var(--surface-sunken)"
		/>
		<circle
			v-if="timer.clock"
			cx="50%"
			cy="50%"
			:r="large ? 80 : 18"
			stroke="var(--accent)"
			stroke-linecap="round"
			pathLength="100"
			:stroke-dasharray="progress.toFixed(1) + ' 100'"
		/>
	</svg>
</template>
<style scoped>
svg {
	flex: none;
	transform: rotate(-90deg);
}
</style>
