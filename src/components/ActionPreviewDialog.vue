<script setup lang="ts">
import type { CatalogCardEntry } from './catalogTable'
import type { ActionPreview, FormField, FormValues } from './formDialog'
import { formActions } from '../utils/actionDraft'
import { useActionLabels } from '../composables/useActionLabels'
import { actionWindows } from '../interface/application'
import UseDialog from './UseDialog.vue'
import { changeEntry } from '../utils/formRows'
import { entryChange } from '../utils/formatResource'
import ChangeList from './ChangeList.vue'
import UiFormSection from './ui/UiFormSection.vue'

const props = defineProps<
	| { entry: CatalogCardEntry; field?: never; values?: never }
	| { entry?: never; field: FormField; values: FormValues }
>()
defineEmits<{ close: [] }>()
const named = useActionLabels()
const settings: ActionPreview | undefined = props.entry
	? { wheelCost: props.entry.group?.cost, manual: props.entry.isManualChange }
	: props.field.actionPreview?.(props.values)
function previewActions() {
	if (props.entry) {
		const { name, entries, applyMode, allowActionSkips, skipMissingRemovals } =
			props.entry
		return {
			text: name,
			entries: entries ?? [],
			applyMode: applyMode ?? 'all',
			allowActionSkips,
			skipMissingRemovals,
		}
	}
	const input = formActions(props.values, props.field.key)
	return {
		...input,
		text: String(props.values.name ?? ''),
		entries: input.entries.map((row, i) => ({ ...named(row), entryId: i + 1 })),
	}
}
const modifiers = settings?.modifiers?.flatMap((row) => {
	const entry = changeEntry(row, 'modifier')
	return entry ? [entryChange(named(entry))] : []
})
const subject = {
	...previewActions(),
	title: 'Предпросмотр',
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
