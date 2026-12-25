<script setup lang="ts">
import { computed, ref } from 'vue'
import UiField from './ui/UiField.vue'
import UiIconButton from './ui/UiIconButton.vue'
import UiPicker from './ui/UiPicker.vue'
import { SPAN_STEPS, splitSpan } from '../utils/format'

const { time, invalid } = defineProps<{ time?: boolean; invalid?: boolean }>()
const value = defineModel<number>({ required: true })
const label = time ? 'Время действия' : 'Сколько раз'
const unit = ref(
	time
		? value.value && value.value % 3600 !== 0
			? splitSpan(value.value).unit
			: 3600
		: 1,
)
const amount = computed(() => value.value / unit.value)
const limit = computed(() =>
	time ? Math.floor(9_223_372_036 / unit.value) : 2_147_483_647,
)
function adjust(by: number) {
	value.value =
		Math.max(1, Math.min(limit.value, Math.floor(amount.value || 0) + by)) *
		unit.value
}
function update(event: Event) {
	const input = event.target as HTMLInputElement
	const count = input.valueAsNumber
	value.value = Number.isInteger(count) ? count * unit.value : 0
}
function changeUnit(next: string) {
	const current = amount.value
	unit.value = Number(next)
	value.value = current * unit.value
}
</script>
<template>
	<UiField group :label :invalid>
		<div class="amount">
			<div class="stepper" :class="{ 'stepper--invalid': invalid }">
				<UiIconButton
					type="button"
					size="sm"
					icon="minus"
					:disabled="amount <= 1"
					:label="'Уменьшить — ' + label"
					@click="adjust(-1)"
				/>
				<input
					:value="amount || ''"
					type="number"
					step="1"
					min="1"
					:max="limit"
					:aria-label="label"
					:aria-invalid="invalid || undefined"
					:data-control="time ? 'duration' : 'count'"
					@input="update"
				/>
				<UiIconButton
					type="button"
					size="sm"
					icon="plus"
					:disabled="amount >= limit"
					:label="'Увеличить — ' + label"
					@click="adjust(1)"
				/>
			</div>
			<UiPicker
				v-if="time"
				:model-value="String(unit)"
				:options="
					SPAN_STEPS.map((s) => ({ label: s.label, value: String(s.seconds) }))
				"
				aria-label="Единица времени"
				@update:model-value="changeUnit"
			/>
		</div>
	</UiField>
</template>
<style scoped>
.amount {
	display: flex;
	align-items: center;
	gap: var(--space-2);
	flex-wrap: wrap;
}
.stepper {
	display: flex;
	align-items: center;
	border: 1px solid var(--border-default);
	border-radius: var(--radius-sm);
	height: 40px;
	width: 180px;
	padding: 0 2px;
}
.stepper--invalid {
	border-color: var(--danger);
}
.stepper:focus-within {
	box-shadow: var(--shadow-focus);
}
input {
	min-width: 0;
	flex: 1;
	text-align: center;
	font: 500 15px var(--font-mono);
	appearance: textfield;
	color: var(--text-strong);
	background: none;
	outline: none;
}
input::-webkit-inner-spin-button,
input::-webkit-outer-spin-button {
	appearance: none;
}
.amount :deep(.ui-picker-field) {
	width: 130px;
}
</style>
