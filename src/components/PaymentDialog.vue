<script setup lang="ts">
import { useResourceCard } from '../composables/useResourceCard'
import { paymentInterface } from '../interface/application'
import { computed } from 'vue'
import FormDialog from './FormDialog.vue'
import type { FormSection, FormValues } from './formDialog'
import { useResourcesStore } from '../stores/resourcesStore'
import { formatCost } from '../utils/formatResource'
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

const nounOf = { item: 'предмет', perk: 'перк', effect: 'эффект' } as const

const rows = computed(() =>
	(choices ?? []).map((choice, index) => ({
		choice,
		index,
		choose: isPicked(choice),
	})),
)

const costText = (choice: PaymentChoice) =>
	formatCost(choice.cost, resourcesStore.pointTypes)

const { trigger } = useResourceCard()
const costs = computed(() => {
	const fixed = rows.value.filter((row) => !row.choose)
	const lines = [{ label: subject + ' стоит ', entries: rows.value }]
	if (fixed.length) lines.push({ label: ' Спишется само: ', entries: fixed })
	return lines
})

/** the rows with copies to choose from; the rest is taken whole */
const sections = computed<FormSection[]>(() =>
	rows.value
		.filter((r) => r.choose)
		.map((r) => ({
			titleResource: r.choice.cost,
			title: `Отдать: ${costText(r.choice)}`,
			fields: [
				{
					key: `row-${r.index}`,
					label: costText(r.choice),
					type: 'pick',
					limit: r.choice.cost.amount,
					required:
						r.choice.cost.kind === 'points'
							? 'выбор'
							: nounOf[r.choice.cost.kind],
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
			<template v-for="line in costs" :key="line.label"
				>{{ line.label
				}}<template v-for="({ choice, index }, i) in line.entries" :key="index"
					>{{ i ? ', ' : ''
					}}<span v-bind="trigger(choice.cost)">{{
						costText(choice)
					}}</span></template
				>.</template
			>
		</template>
	</FormDialog>
</template>
