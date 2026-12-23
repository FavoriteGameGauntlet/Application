<script setup lang="ts">
import { step, type Page } from '../composables/useFormPages'
import { useActionLabels } from '../composables/useActionLabels'
import { useAdminCatalogStore } from '../stores/adminCatalogStore'
import { entryChange } from '../utils/formatResource'
import { modifierEntry, parseTriggers } from '../utils/formRows'
import { triggerActionLabels, triggerEventText } from '../utils/perkTrigger'
import type { FormRow, TriggerFormRow, FormProblem } from './formDialog'
import ActionOptionLine from './ActionOptionLine.vue'
import FormPageLink from './FormPageLink.vue'
import UiAddLink from './ui/UiAddLink.vue'
import RowsEditor from './RowsEditor.vue'
import TriggersEditor from './TriggersEditor.vue'
const {
	field,
	rows = [],
	triggers = [],
	problems,
} = defineProps<{
	field: string
	page?: Page
	rows?: FormRow[]
	triggers?: TriggerFormRow[]
	problems: FormProblem[]
}>()
defineEmits<{ enter: [ReturnType<typeof step>, boolean?] }>()
const store = useAdminCatalogStore()
const named = useActionLabels()
function change(r: FormRow) {
	const action = modifierEntry(r)
	return action ? entryChange(named(action)) : { text: 'Заполни изменение' }
}
function event(row: TriggerFormRow) {
	if (!row.eventKind) return 'Выбери событие'
	const t = parseTriggers([row])[0]
	return triggerEventText({
		...t,
		pointTypeName: store.targets.points.find((p) => p.id === t.pointTypeId)
			?.name,
		itemName: store.targets.item.find((p) => p.id === t.itemId)?.name,
		exchangeName: store.exchangeOptions.find((p) => p.id === t.exchangeId)
			?.name,
	})
}
function problem(i: number) {
	const item = problems.find((p) => p.row === i)
	return item ? { ...item, row: 0 } : undefined
}
</script>
<template>
	<FormPageLink
		v-if="!page"
		:invalid="!!problems.length"
		@click="$emit('enter', step('modifiers', field))"
	>
		Пока перк у игрока
		<template #value
			><span v-if="!rows.length">Без изменений</span
			><ActionOptionLine v-else name="" :changes="rows.map(change)" control
		/></template>
	</FormPageLink>
	<div v-else-if="page.kind === 'modifiers'">
		<FormPageLink
			v-for="(row, i) in rows"
			:key="i"
			:invalid="!!problem(i)"
			@click="$emit('enter', step('modifier', field, i))"
		>
			<ActionOptionLine name="" :changes="[change(row)]" control />
		</FormPageLink>
		<UiAddLink @click="$emit('enter', step('modifier', field), true)"
			>Добавить изменение очков</UiAddLink
		>
	</div>
	<RowsEditor
		v-else-if="page.kind === 'modifier'"
		label=""
		single
		variant="modifier"
		:model-value="[rows[page.index!]]"
		:problem="problem(page.index!)"
	/>
	<TriggersEditor
		v-else-if="page.kind === 'trigger'"
		label=""
		single
		:model-value="[triggers[page.index!]]"
		:invalid="!!problem(page.index!)"
	/>
	<div v-else>
		<FormPageLink
			v-for="(trigger, i) in triggers"
			:key="i"
			:invalid="!!problem(i)"
			@click="$emit('enter', step('trigger', field, i))"
		>
			{{ event(trigger)
			}}<template #value>{{ triggerActionLabels[trigger.action] }}</template>
		</FormPageLink>
		<UiAddLink @click="$emit('enter', step('trigger', field), true)"
			>Добавить триггер</UiAddLink
		>
	</div>
</template>
