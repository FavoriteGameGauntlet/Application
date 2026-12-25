<script setup lang="ts">
import type { FormField, FormValues } from './formDialog'
import { formActions } from '../utils/actionDraft'
import { useActionLabels } from '../composables/useActionLabels'
import { actionWindows } from '../interface/application'
import UseDialog from './UseDialog.vue'
import { changeEntry } from '../utils/formRows'
import { entryChange } from '../utils/formatResource'
import ChangeList from './ChangeList.vue'
import UiFormSection from './ui/UiFormSection.vue'

const { field, values } = defineProps<{
	field: FormField
	values: FormValues
}>()
defineEmits<{ close: [] }>()
const named = useActionLabels()
const input = formActions(values, field.key)
const settings = field.actionPreview?.(values)
const modifiers = settings?.modifiers?.flatMap((row) => {
	const entry = changeEntry(row, 'modifier')
	return entry ? [entryChange(named(entry))] : []
})
const subject = {
	...input,
	entries: input.entries.map((row, i) => ({ ...named(row), entryId: i + 1 })),
	title: 'Предпросмотр',
	text: String(values.name ?? ''),
	conditions: settings?.conditions ?? [],
	wheelCost: settings?.wheelCost,
}
</script>
<template>
	<UseDialog
		preview
		:location="actionWindows.preview"
		:subject
		@close="$emit('close')"
	>
		<p v-if="settings?.description" class="description">
			{{ settings.description }}
		</p>
		<UiFormSection v-if="modifiers?.length" title="Пока перк у игрока">
			<ChangeList :changes="modifiers" />
		</UiFormSection>
		<p v-if="settings?.manual">Потом ручное изменение</p>
	</UseDialog>
</template>
<style scoped>
.description {
	white-space: pre-wrap;
	overflow-wrap: anywhere;
}
</style>
