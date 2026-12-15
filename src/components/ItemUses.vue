<script setup lang="ts">
import type { UserItem } from '../api-facade/contracts'
import { usesCounter } from '../utils/formatResource'
import UiCounter from './ui/UiCounter.vue'

defineProps<{ copies: UserItem[] }>()
</script>

<template>
	<ol class="item-uses" :aria-label="copies[0]?.name">
		<li v-for="(item, index) in copies" :key="item.id">
			<span>{{ index + 1 }}</span>
			<UiCounter v-bind="usesCounter(item)" />
		</li>
	</ol>
</template>

<style scoped>
.item-uses {
	display: flex;
	flex-direction: column;
	gap: 6px;
	margin: 0;
	padding: 0;
	list-style: none;
	font: var(--type-body-sm);
	color: var(--text-muted);
	font-variant-numeric: tabular-nums;
}
li {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 10px;
}
</style>
