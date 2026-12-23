<script setup lang="ts">
import type { FormField, FormValues } from './formDialog'
import { formActions } from '../utils/actionDraft'
import { useActionLabels } from '../composables/useActionLabels'
import { actionWindows } from '../interface/application'
import UseDialog from './UseDialog.vue'
const { field, values } = defineProps<{
	field: FormField
	values: FormValues
}>()
defineEmits<{ close: [] }>()
const named = useActionLabels()
const input = formActions(values, field.key)
const settings = field.actionPreview?.(values)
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
	/>
</template>
