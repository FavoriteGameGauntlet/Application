<script lang="ts">
import type { ChangeRow } from '../api-facade/contracts'

export type ResourceType = ChangeRow['kind'] | 'shared-points' | 'picked'
export type ResourceAction = 'get' | 'lose' | 'copy' | 'delete' | 'give'

const types = [
	{ value: 'points', label: 'Очки' },
	{ value: 'shared-points', label: 'Общие очки' },
	{ value: 'item', label: 'Предмет' },
	{ value: 'perk', label: 'Перк' },
	{ value: 'effect', label: 'Эффект' },
]
const changes = [
	{
		options: [
			{ value: 'get', label: 'Получает' },
			{ value: 'lose', label: 'Теряет' },
		],
	},
]
const pointActions = [
	{ options: [...changes[0].options, { value: 'give', label: 'Передаёт' }] },
]
const pickedActions = [
	{
		title: 'Выбор игрока',
		options: [
			{ value: 'copy', label: 'Копирует' },
			{ value: 'delete', label: 'Удаляет' },
			{ value: 'give', label: 'Передаёт' },
		],
	},
]
</script>

<script setup lang="ts">
import { computed } from 'vue'
import type { RowsVariant } from './formDialog'
import UiInput from './ui/UiInput.vue'
import type { OptionGroup } from './ui/UiOptionList.vue'
import UiPicker from './ui/UiPicker.vue'

const { variant, type, resources, copy, action } = defineProps<{
	variant: RowsVariant | 'manual'
	type: ResourceType
	resources: OptionGroup['options']
	resource: string
	copy?: boolean
	action?: ResourceAction
	amount: string
	fixed?: boolean
	invalidResource?: boolean
	invalidAmount?: boolean
	invalidAction?: boolean
	errorId?: string
}>()

defineEmits<{
	kind: [value: ResourceType]
	target: [value: string]
	act: [value: ResourceAction]
	quantity: [value: string]
}>()

const sub = computed(() => variant !== 'manual')
const picked = computed(() => type === 'picked')
const typeOptions = computed(() => {
	if (variant === 'modifier')
		return types.filter(
			(t) => t.value === 'points' || t.value === 'shared-points',
		)
	if (variant === 'item-entry')
		return [...types, { value: 'picked', label: 'Выбор игрока' }]
	return types
})
const placeholder = computed(() => {
	if (picked.value) return 'Выбирает игрок'
	if (!resources.length) return copy ? 'Нет копий' : 'Нет вариантов'
	return copy ? 'Выбери копию' : 'Выбери ресурс'
})

// The action owns the sign. Normalize the field even when the model value stays the same.
function normalizeAmount(event: Event) {
	const input = event.currentTarget as HTMLInputElement
	input.value =
		variant === 'manual'
			? input.value.replace(/[^0-9]/g, '')
			: input.value.replace(/^[-+−\s]+/, '')
}
</script>

<template>
	<UiPicker
		label="Тип"
		:sub
		:options="typeOptions"
		:model-value="type"
		:panel-width="200"
		@update:model-value="$emit('kind', $event as ResourceType)"
	/>
	<UiPicker
		:label="copy ? 'Копия' : 'Ресурс'"
		:sub
		:options="resources"
		:model-value="resource"
		:panel-width="300"
		:disabled="!resources.length"
		:placeholder
		:invalid="invalidResource"
		:aria-describedby="invalidResource ? errorId : undefined"
		:show-selected-hint="copy"
		@update:model-value="$emit('target', $event)"
	/>
	<UiPicker
		v-if="action"
		label="Действие"
		:sub
		:groups="
			picked
				? pickedActions
				: variant === 'item-entry' && type === 'points'
					? pointActions
					: changes
		"
		:model-value="action"
		:panel-width="190"
		:invalid="invalidAction"
		:aria-describedby="invalidAction ? errorId : undefined"
		@update:model-value="$emit('act', $event as ResourceAction)"
	/>
	<UiInput
		label="Количество"
		:sub
		numeric
		compact
		:model-value="amount"
		:disabled="fixed"
		:invalid="invalidAmount"
		:aria-invalid="invalidAmount || undefined"
		:aria-describedby="invalidAmount ? errorId : undefined"
		@input.capture="normalizeAmount"
		@update:model-value="$emit('quantity', $event)"
	/>
</template>
