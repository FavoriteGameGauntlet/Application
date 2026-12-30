<script setup lang="ts">
import type {
	AdminExchangeInput,
	ResourceActionRow,
} from '../../../api-facade/contracts'
import { useActionLabels } from '../../../composables/useActionLabels'
import { actionWindows } from '../../../interface/application'
import UseDialog, { type UseSubject } from '../../../components/UseDialog.vue'
import { isPayment, useExchangeSides } from '../exchange'
import ExchangeChoices from './ExchangeChoices.vue'
const { input } = defineProps<{ input: AdminExchangeInput }>()
defineEmits<{ close: [] }>()
const named = useActionLabels()
let id = 0
const nameEntry = (row: ResourceActionRow) => ({ ...named(row), entryId: ++id })
const { sides, selected, selectionProblem, optionalRemovalIds } =
	useExchangeSides({
		...input,
		available: true,
		sourceEntries: input.sourceEntries.map(nameEntry),
		targetEntries: input.targetEntries.map(nameEntry),
	})
const subject: UseSubject = {
	title: 'Предпросмотр',
	text: input.name,

	applyMode: 'all',
	optionalRemovalIds,
	get entries() {
		return selected.value
			.filter((row) => !isPayment(row))
			.map((row) => ({ ...row, choice: undefined }))
	},
}
</script>
<template>
	<UseDialog
		preview
		:location="actionWindows.preview"
		:subject
		:width="780"
		:preview-status="selectionProblem"
		@close="$emit('close')"
	>
		<template #choices
			><ExchangeChoices :sides :manual="input.isManualChange"
		/></template>
		<template #summary></template>
	</UseDialog>
</template>
