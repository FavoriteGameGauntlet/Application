<script setup lang="ts">
import { step, type Page } from '../composables/useFormPages'
import { useActionLabels } from '../composables/useActionLabels'
import { entryChange } from '../utils/formatResource'
import { changeEntry } from '../utils/formRows'
import type { FormRow, FormProblem } from './formDialog'
import ActionOptionLine from './ActionOptionLine.vue'
import FormPageLink from './FormPageLink.vue'
import UiAddLink from './ui/UiAddLink.vue'
import RowsEditor from './RowsEditor.vue'

const {
	field,
	rows = [],
	reward,
	problems,
} = defineProps<{
	field: string
	page?: Page
	rows?: FormRow[]
	reward: boolean
	problems: FormProblem[]
}>()
defineEmits<{ enter: [ReturnType<typeof step>, boolean?] }>()

const named = useActionLabels()
const detail = reward ? 'rewardEntry' : 'modifier'
const variant = reward ? 'reward' : 'modifier'
function change(r: FormRow) {
	const action = changeEntry(r, variant)
	return action ? entryChange(named(action)) : { text: 'Заполни изменение' }
}
function problem(i: number) {
	const item = problems.find((p) => p.row === i)
	return item ? { ...item, row: 0 } : undefined
}
</script>
<template>
	<FormPageLink
		v-if="!page && !reward"
		:invalid="!!problems.length"
		@click="$emit('enter', step('modifiers', field))"
	>
		Пока перк у игрока
		<template #value
			><span v-if="!rows.length">Без изменений</span
			><ActionOptionLine v-else name="" :changes="rows.map(change)" control
		/></template>
	</FormPageLink>
	<div v-else-if="!page || page.kind === 'modifiers'">
		<FormPageLink
			v-for="(row, i) in rows"
			:key="i"
			:invalid="!!problem(i)"
			@click="$emit('enter', step(detail, field, i))"
		>
			<ActionOptionLine name="" :changes="[change(row)]" control />
		</FormPageLink>
		<UiAddLink @click="$emit('enter', step(detail, field), true)">{{
			reward ? 'Добавить изменение' : 'Добавить изменение очков'
		}}</UiAddLink>
	</div>
	<RowsEditor
		v-else-if="page.kind === detail"
		label=""
		single
		:variant
		:model-value="[rows[page.index!]]"
		:problem="problem(page.index!)"
	/>
</template>
