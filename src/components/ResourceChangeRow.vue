<script lang="ts">
import type { ChangeRow, ResourceAction } from '../api-facade/contracts'
export type { ResourceAction }
export type ResourceType = ChangeRow['kind'] | 'shared-points' | ''

export function allowedType(type: ResourceType, action?: ResourceAction) {
	if (type === 'shared-points')
		return !action || action === 'add' || action === 'remove'
	return !(type === 'points' && action === 'copy')
}

const types: { value: ResourceType; label: string }[] = [
	{ value: 'points', label: 'Очки' },
	{ value: 'shared-points', label: 'Общие очки' },
	{ value: 'item', label: 'Предмет' },
	{ value: 'perk', label: 'Перк' },
	{ value: 'effect', label: 'Эффект' },
]
const changes = [
	{ value: 'add', label: 'Добавить' },
	{ value: 'remove', label: 'Убрать' },
]
const allActions = [
	...changes,
	{ value: 'copy', label: 'Скопировать' },
	{ value: 'give', label: 'Передать' },
	{ value: 'take', label: 'Забрать' },
]
</script>

<script setup lang="ts" generic="Row">
import { computed } from 'vue'
import type { RowsVariant } from './formDialog'
import UiIconButton from './ui/UiIconButton.vue'
import UiInput from './ui/UiInput.vue'
import type { OptionGroup } from './ui/UiOptionList.vue'
import UiPicker from './ui/UiPicker.vue'

const rows = defineModel<Row[]>('rows', { required: true })
const { variant, type, resources, copy, action, index } = defineProps<{
	index: number
	variant: RowsVariant | 'manual'
	type: ResourceType
	resources: OptionGroup['options']
	resource: string
	copy?: boolean
	action?: ResourceAction
	amount: string
	fixed?: boolean
	fixedResource?: boolean
	keep?: boolean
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
const typeOptions = computed(() =>
	types.filter((t) =>
		variant === 'modifier'
			? t.value === 'points' || t.value === 'shared-points'
			: allowedType(t.value, action),
	),
)
const placeholder = computed(() => {
	if (!type) return 'Выбери тип'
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
	<div class="change" :class="`change--${variant}`">
		<div class="change__fields">
			<UiPicker
				v-if="action"
				label="Действие"
				:sub
				:options="variant === 'action' ? allActions : changes"
				:model-value="action"
				:panel-width="190"
				:invalid="invalidAction"
				:aria-describedby="invalidAction ? errorId : undefined"
				@update:model-value="$emit('act', $event as ResourceAction)"
			/>
			<UiPicker
				class="type-field"
				label="Тип"
				placeholder="Выбери тип"
				:sub
				:options="typeOptions"
				:model-value="type"
				:panel-width="200"
				@update:model-value="$emit('kind', $event as ResourceType)"
			/>
			<slot name="who" />
			<UiPicker
				class="resource-field"
				:label="copy ? 'Копия' : 'Ресурс'"
				:sub
				:options="resources"
				:model-value="resource"
				:panel-width="300"
				:disabled="!resources.length || fixedResource"
				:placeholder
				:invalid="invalidResource"
				:aria-describedby="invalidResource ? errorId : undefined"
				:show-selected-hint="copy"
				@update:model-value="$emit('target', $event)"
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
			<slot name="preview" />
		</div>
		<UiIconButton
			v-if="!keep"
			class="change__remove"
			type="button"
			icon="x"
			size="sm"
			:label="variant === 'manual' ? `Убрать изменение ${index + 1}` : 'Убрать'"
			@click="rows = rows.filter((_, i) => i !== index)"
		/>
		<slot name="error" />
	</div>
</template>

<style scoped>
.change {
	display: grid;
	grid-template-columns: minmax(0, 1fr) 32px;
	gap: 10px var(--space-2);
	align-items: end;
}

.change__fields {
	display: grid;
	grid-template-columns: 138px 125px minmax(0, 1fr) 90px;
	align-items: end;
	gap: inherit;
}

.change__remove {
	margin-bottom: var(--space-1);
}

.change--cost .change__fields {
	grid-template-columns: 128px minmax(0, 1fr) 90px;
}

.change--action,
.change--manual {
	grid-template-columns: minmax(0, 1fr) 44px;
}

.change--action .change__fields {
	grid-template-columns: repeat(3, minmax(0, 1fr));
}

.change--manual {
	column-gap: var(--space-3);
}

.change--manual .change__fields {
	grid-template-columns: repeat(2, minmax(0, 1fr)) minmax(180px, 1.35fr);
}

/* The fields determine the height. Validation messages occupy a separate row. */
:is(.change--manual, .change--action) .change__remove {
	min-width: 100%;
	min-height: 100%;
	margin-bottom: 0;
}

@container (width >= 675px) {
	.change--action .change__fields {
		grid-template-columns:
			minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.1fr)
			minmax(0, 1.4fr) 90px;
	}
}
@container (535px <= width < 675px) {
	.change--action .change__fields > :nth-child(4) {
		grid-column: span 2;
	}
}
@container (width < 535px) {
	.change--action .change__fields > :nth-child(4) {
		grid-column: 1/-1;
		grid-row: 3;
	}
	.change--action .change__fields > :nth-child(5) {
		grid-column: 2;
		grid-row: 2;
	}
}
@container (width < 330px) {
	.change.change--action {
		grid-template-columns: minmax(0, 1fr);
		position: relative;
	}
	.change.change--action .change__remove {
		position: absolute;
		bottom: 4px;
		right: 0;
		min-height: 32px;
		min-width: 32px;
	}
	.change--action:has(.change__remove) .change__fields > :nth-child(4) {
		margin-right: 40px;
	}
}
.change--action:not(:has(.change__remove)) {
	grid-template-columns: minmax(0, 1fr);
}

@container (width < 590px) {
	.change--manual {
		grid-template-columns: minmax(0, 1fr) 38px;
		gap: var(--space-3) var(--space-2);
	}
	.change--manual .change__fields {
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}
	.change--manual .change__remove {
		min-width: 44px;
	}
}

@container (width < 535px) {
	.change--action {
		grid-template-columns: minmax(0, 1fr) 38px;
	}
	.change:not(.change--cost, .change--manual) .change__fields {
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}
	:is(.change--change, .change--reward, .change--modifier) .change__remove {
		align-self: center;
	}
}

@container (width < 425px) {
	.change--cost .change__fields {
		grid-template-columns: minmax(0, 1fr) 95px;
	}
	.change--cost .change__fields > :first-child {
		grid-column: 1 / -1;
	}
	.change--cost .change__remove {
		align-self: center;
	}
}

@container (width < 414px) {
	.change--manual .change__fields {
		grid-template-columns: minmax(0, 1fr);
	}
}
</style>
