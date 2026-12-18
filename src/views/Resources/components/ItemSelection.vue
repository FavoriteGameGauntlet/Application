<script setup lang="ts">
import { computed } from 'vue'
import type { UserItem } from '../../../api-facade/contracts'
import UiCounter from '../../../components/ui/UiCounter.vue'
import UiPickList from '../../../components/ui/UiPickList.vue'
import { usesCounter } from '../../../utils/formatResource'

const { copies, requireUses, previewUse } = defineProps<{
	copies: UserItem[]
	compact?: boolean
	previewUse?: boolean
	requireUses?: boolean
}>()
const selected = defineModel<number>()
const options = computed(() =>
	copies.map((item, index) => ({
		value: String(item.id),
		label: 'Экземпляр ' + (index + 1),
		counter: {
			...usesCounter(item),
			previewUse:
				previewUse && (copies.length === 1 || selected.value === item.id),
		},
		disabled: requireUses && item.usesLeft === 0,
	})),
)
</script>
<template>
	<UiPickList
		v-if="copies.length > 1"
		class="copies"
		:class="{ compact }"
		label="Выбери экземпляр предмета"
		:options
		:limit="1"
		arrow-navigation
		:model-value="selected === undefined ? [] : [String(selected)]"
		@update:model-value="selected = Number($event[0])"
	/>
	<div v-else-if="options.length" class="copy">
		<UiCounter v-bind="options[0].counter" />
	</div>
</template>
<style scoped>
.copies {
	/* Keep the accessible labels inside the scrolling card. */
	position: relative;
	--pick-list-selected-bg: transparent;
}
.copy,
.copies.compact :deep(.ui-pick-list__row) {
	min-height: var(--space-8);
}
.copy {
	display: flex;
	align-items: center;
	/* Reserve the same space as the radio and gap in a selectable row. */
	padding-inline-start: var(--space-8);
}
.copies :deep(.ui-pick-list__label) {
	position: absolute;
	width: 1px;
	height: 1px;
	overflow: hidden;
	clip-path: inset(50%);
}
.copy,
.copies :deep(.ui-pick-list__counter) {
	--counter-width: 108px;
}
.copies :deep(.ui-pick-list__counter) {
	margin-left: 0;
}
</style>
