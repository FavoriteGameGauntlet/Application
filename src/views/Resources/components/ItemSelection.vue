<script setup lang="ts">
import { useResourceCard } from '../../../composables/useResourceCard'
import { useId } from 'vue'
import type { UserItem } from '../../../api-facade/contracts'
import UiCounter from '../../../components/ui/UiCounter.vue'
import { usesCounter } from '../../../utils/formatResource'

const { preview } = useResourceCard()

defineProps<{ copies: UserItem[]; fixed?: boolean; requireUses?: boolean }>()
const selected = defineModel<number>()
const group = useId()
</script>
<template>
	<div class="items" role="group" aria-label="Осталось применений">
		<template v-for="(item, index) in copies" :key="item.id">
			<label
				v-if="!fixed || item.id === selected"
				class="choice"
				v-bind="preview({ kind: 'item', id: item.itemId })"
				:class="{
					'choice--selected':
						!fixed && copies.length > 1 && selected === item.id,
				}"
			>
				<input
					v-if="!fixed && copies.length > 1"
					v-model="selected"
					type="radio"
					:name="group"
					:value="item.id"
					:disabled="requireUses && item.usesLeft === 0"
				/>
				<span data-card-label>{{ index + 1 }}</span>
				<UiCounter class="counter" v-bind="usesCounter(item)" />
			</label>
		</template>
	</div>
</template>
<style scoped>
.items {
	display: grid;
	gap: var(--space-2);
	min-width: 0;
}
.choice {
	padding: 10px 12px;
	display: flex;
	align-items: center;
	gap: 12px;
	border: 1px solid var(--border-default);
	border-radius: var(--radius-sm);
	font: var(--type-body-sm);
	color: var(--text-muted);
}
.choice:has(input) {
	cursor: pointer;
}
.choice:has(input:disabled) {
	cursor: not-allowed;
	opacity: 0.6;
}
.choice--selected {
	background: var(--accent-soft);
	border-color: var(--accent);
}
input {
	cursor: inherit;
	accent-color: var(--accent);
	height: 16px;
	width: 16px;
	margin: 0;
}
.counter {
	margin-inline-start: auto;
}
</style>
