<script setup lang="ts">
import type { ExchangeRow } from '../exchange'
defineProps<{ item: ExchangeRow }>()
</script>
<template>
	<span
		>{{ item.label
		}}<span
			v-if="item.entry.kind === 'item'"
			class="quantity"
			:aria-label="'Количество: ' + item.amount"
			>×{{ item.amount }}</span
		></span
	>
</template>
<style scoped>
.quantity {
	display: inline-block;
	margin-left: 6px;
	vertical-align: middle;
	white-space: nowrap;
	font: var(--type-mono);
	font-weight: var(--fw-semibold);
	color: var(--text-strong);
	padding: 2px 7px;
	border-radius: var(--radius-sm);
	background: var(--surface-sunken);
}
</style>
