<script setup lang="ts">
import { computed } from 'vue'
import type { UserItem } from '../../../api-facade/contracts'
import UiCounter from '../../../components/ui/UiCounter.vue'
import UiPickList from '../../../components/ui/UiPickList.vue'
import { usesCounter } from '../../../utils/formatResource'

const { copies, fixed, requireUses } = defineProps<{
	copies: UserItem[]
	compact?: boolean
	fixed?: boolean
	requireUses?: boolean
}>()
const selected = defineModel<number>()
const options = computed(() =>
	copies.map((item, index) => ({
		value: String(item.id),
		label: String(index + 1),
		counter: usesCounter(item),
		disabled: requireUses && item.usesLeft === 0,
	})),
)
const current = computed(() =>
	fixed
		? options.value.find((item) => item.value === String(selected.value))
		: options.value[0],
)
</script>
<template>
	<UiPickList
		v-if="!fixed && copies.length > 1"
		class="copies"
		:class="{ compact }"
		label="Выбери номер предмета"
		:options
		:limit="1"
		arrow-navigation
		:model-value="selected === undefined ? [] : [String(selected)]"
		@update:model-value="selected = Number($event[0])"
	/>
	<div v-else-if="current" class="copy" :class="{ compact }">
		<span>{{ current.label }}</span>
		<UiCounter v-bind="current.counter" />
	</div>
</template>
<style scoped>
.copies {
	--pick-list-selected-bg: transparent;
}
.copy {
	display: flex;
	align-items: center;
	justify-content: space-between;
	min-height: 44px;
}
.copy.compact,
.copies.compact :deep(.ui-pick-list__row) {
	min-height: var(--space-8);
	justify-content: flex-start;
	gap: var(--space-3);
}
.copies.compact :deep(.ui-pick-list__label) {
	min-width: 2ch;
	font-variant-numeric: tabular-nums;
}
.copies.compact :deep(.ui-pick-list__counter) {
	margin-left: 0;
	--counter-width: 68px;
}
</style>
