<script setup lang="ts">
import { Temporal } from '@js-temporal/polyfill'
import { computed, ref } from 'vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiCalendarMonth from '../../../components/ui/UiCalendarMonth.vue'
import UiField from '../../../components/ui/UiField.vue'
import { today, type Day } from '../../../utils/calendar'

const from = defineModel<string>('from', { required: true })
const to = defineModel<string>('to', { required: true })
const fields = [
	{ key: 'from', label: 'С даты' },
	{ key: 'to', label: 'По дату' },
] as const
type Bound = (typeof fields)[number]['key']
const bounds = computed(() => ({ from: from.value, to: to.value }))
const picking = ref<Bound>()
let trigger: HTMLButtonElement | null = null

function toggle(bound: Bound, event: MouseEvent) {
	trigger = event.currentTarget as HTMLButtonElement
	picking.value = picking.value === bound ? undefined : bound
}
function pick(day: Day) {
	if (picking.value === 'from') from.value = day
	if (picking.value === 'to') to.value = day
	picking.value = undefined
	trigger?.focus()
}
const dateLabel = (day: Day) =>
	day
		? Temporal.PlainDate.from(day).toLocaleString('ru-RU', {
				year: 'numeric',
				month: '2-digit',
				day: '2-digit',
			})
		: 'Любая'
</script>
<template>
	<div class="dates">
		<UiField v-for="field in fields" :key="field.key" :label="field.label">
			<UiButton
				type="button"
				variant="outline"
				icon="calendar"
				:aria-expanded="picking === field.key"
				@click="toggle(field.key, $event)"
				>{{ dateLabel(bounds[field.key]) }}</UiButton
			>
		</UiField>
		<div v-if="picking" class="dates__calendar">
			<UiCalendarMonth
				:key="picking"
				:initial-day="bounds[picking] || from || to || today()"
				:start="from"
				:end="to"
				:min="picking === 'to' ? from : undefined"
				:max="picking === 'from' ? to : undefined"
				@pick="pick"
			/>
			<UiButton
				v-if="bounds[picking]"
				type="button"
				variant="ghost"
				full-width
				@click="pick('')"
				>Убрать дату</UiButton
			>
		</div>
	</div>
</template>
<style scoped>
.dates {
	display: grid;
	grid-template-columns: repeat(2, minmax(0, 1fr));
	gap: var(--space-3);
}
.dates__calendar {
	grid-column: 1 / -1;
}
</style>
