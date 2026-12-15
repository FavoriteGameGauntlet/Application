<script lang="ts">
export type CounterProps = {
	value: number
	max: number
	label: string
	showMeter?: boolean
}
export const counterDescription = ({ label, value, max }: CounterProps) =>
	label + ': ' + value + '. Максимум: ' + max
</script>
<script setup lang="ts">
import { computed } from 'vue'
const props = defineProps<CounterProps>()
const description = computed(() => counterDescription(props))
const fraction = computed(() =>
	props.max > 0 ? Math.min(1, Math.max(0, props.value / props.max)) : 0,
)
</script>

<template>
	<span
		class="counter"
		role="img"
		:aria-label="description"
		:title="description"
	>
		<template v-if="showMeter">
			<span v-if="max > 0 && max <= 5" class="track" aria-hidden="true">
				<i
					v-for="k in max"
					:key="k"
					class="segment"
					:class="{ filled: k <= value }"
				></i>
			</span>
			<span v-else class="track segment" aria-hidden="true">
				<i class="filled" :style="{ width: fraction * 100 + '%' }"></i>
			</span>
		</template>
		<span class="fraction"
			><strong>{{ value }}</strong
			><span>/{{ max }}</span></span
		>
	</span>
</template>

<style scoped>
.counter {
	display: inline-flex;
	align-items: center;
	gap: var(--space-2);
	font: var(--counter-font, var(--type-mono));
	color: var(--text-muted);
	font-variant-numeric: tabular-nums;
	white-space: nowrap;
}
.fraction {
	display: inline-flex;
	justify-content: flex-end;
}
.track + .fraction {
	min-width: 4ch;
}
strong {
	color: var(--text-strong);
	font-weight: var(--fw-bold);
}
.track {
	width: var(--counter-width, 68px);
	display: flex;
	gap: 3px;
	height: 6px;
}
.track > .segment {
	flex: 1;
}
.segment {
	background: var(--border-default);
	border-radius: 2px;
	overflow: hidden;
}
.filled {
	background: var(--accent);
}
</style>
