<script setup lang="ts">
import { resourceNoun } from '../utils/actionKind'
import { paymentInterface } from '../interface/application'
import { computed } from 'vue'
import FormDialog from './FormDialog.vue'
import type { FormSection, FormValues } from './formDialog'
import { useResourcesStore } from '../stores/resourcesStore'
import ChangeList from './ChangeList.vue'
import { costChange, changeText } from '../utils/formatResource'
import { isPicked, type PaymentChoice } from '../utils/payment'

type Props = {
	/** set while the dialog is open */
	choices: PaymentChoice[] | null
	/** what is paid for, the start of the subtitle: «Прокрут», «Обмен» */
	subject: string
}

const { choices, subject } = defineProps<Props>()

const emit = defineEmits<{
	close: []
	confirm: [picked: Record<number, number[]>]
}>()

const resourcesStore = useResourcesStore()

const rows = computed(() =>
	(choices ?? []).map((choice, index) => ({
		choice,
		index,
		choose: isPicked(choice),
		change: costChange(choice.cost, resourcesStore.pointTypes),
	})),
)

const costs = computed(() => {
	const fixed = rows.value.filter((row) => !row.choose)
	const lines = [{ label: subject + ' стоит', entries: rows.value }]
	if (fixed.length) lines.push({ label: 'Спишется само', entries: fixed })
	return lines
})

/** the rows with copies to choose from; the rest is taken whole */
const sections = computed<FormSection[]>(() =>
	rows.value
		.filter((r) => r.choose)
		.map((r) => ({
			title: 'Отдать',
			titleChange: r.change,
			fields: [
				{
					key: `row-${r.index}`,
					label: changeText(r.change),
					type: 'pick',
					limit: r.choice.cost.amount,
					...(r.choice.options.length < r.choice.cost.amount && {
						invalid: true,
						hint: 'Не хватает доступных экземпляров для оплаты.',
					}),
					required:
						r.choice.cost.kind === 'points'
							? 'выбор'
							: resourceNoun[r.choice.cost.kind],
					options: r.choice.options.map((o) => ({
						value: String(o.id),
						label: o.label,
						resource: r.choice.cost,
						counter: o.counter,
					})),
				},
			],
		})),
)

const onSave = (values: FormValues) => {
	const picked: Record<number, number[]> = {}

	rows.value
		.filter((r) => r.choose)
		.forEach((r) => {
			picked[r.index] = (values[`row-${r.index}`] as string[]).map(Number)
		})

	emit('confirm', picked)
}
</script>

<template>
	<FormDialog
		:location="paymentInterface"
		:open="!!choices"
		:sections
		:initial="{}"
		submit-label="Заплатить"
		:width="480"
		@close="emit('close')"
		@save="onSave"
	>
		<template #subtitle>
			<div class="costs">
				<ChangeList
					v-for="line in costs"
					:key="line.label"
					:changes="line.entries.map((r) => r.change)"
					>{{ line.label }}</ChangeList
				>
			</div>
		</template>
	</FormDialog>
</template>
<style scoped>
.costs {
	display: grid;
	gap: var(--space-2);
}
</style>
