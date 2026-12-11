<script setup lang="ts">
import { ref, useId, useTemplateRef, watch } from 'vue'
import { shortDate, today } from '../../utils/calendar'
import UiCalendarMonth from './UiCalendarMonth.vue'
import UiPopover from './UiPopover.vue'
import UiIconButton from './UiIconButton.vue'

const { optional, unbounded, orderInvalid } = defineProps<{
	optional?: boolean
	unbounded?: boolean
	orderInvalid?: boolean
}>()
const start = defineModel<string>('start', { required: true })
const end = defineModel<string>('end', { required: true })
const picking = ref<'start' | 'end'>()
const calendarId = useId()
const startButton = useTemplateRef<HTMLButtonElement>('startButton')
const endButton = useTemplateRef<HTMLButtonElement>('endButton')
const toggle = (which: 'start' | 'end') => {
	picking.value = picking.value === which ? undefined : which
}
watch(
	() => unbounded,
	(value) => {
		if (value && picking.value === 'end') picking.value = 'start'
	},
)
const closeCalendar = () => {
	const trigger = picking.value === 'end' ? endButton : startButton
	picking.value = undefined
	trigger.value?.focus()
}
const clearDate = (which: 'start' | 'end') => {
	if (which === 'start') start.value = ''
	else end.value = ''
	picking.value = undefined
	const trigger = which === 'start' ? startButton : endButton
	trigger.value?.focus()
}
const pick = (day: string) => {
	if (picking.value === 'start') {
		start.value = day
		if (!unbounded && !optional) {
			end.value = ''
			picking.value = 'end'
			return
		}
	} else end.value = day
	closeCalendar()
}
</script>
<template>
	<div class="dates">
		<div class="group">
			<span class="label">Дата начала</span>
			<div class="pair" :class="{ 'pair--time': $slots['start-time'] }">
				<div class="date-field">
					<button
						ref="startButton"
						class="day"
						type="button"
						:aria-controls="picking ? calendarId : undefined"
						:aria-expanded="picking === 'start'"
						:aria-label="`Дата начала: ${start ? shortDate(start) : 'Любая'}`"
						@click="toggle('start')"
					>
						{{ start ? shortDate(start) : 'Любая' }}
					</button>
					<UiIconButton
						v-if="optional && start"
						class="date-field__clear"
						type="button"
						icon="x"
						size="sm"
						label="Очистить дату начала"
						@click="clearDate('start')"
					/>
				</div>
				<slot name="start-time" />
			</div>
		</div>
		<div class="group">
			<div class="head">
				<span class="label">Дата окончания</span><slot name="end-label" />
			</div>
			<div
				v-if="!unbounded"
				class="pair"
				:class="{ 'pair--time': $slots['end-time'] }"
			>
				<div class="date-field">
					<button
						ref="endButton"
						class="day"
						:class="{ invalid: orderInvalid }"
						type="button"
						:aria-controls="picking ? calendarId : undefined"
						:aria-expanded="picking === 'end'"
						:aria-label="`Дата окончания: ${end ? shortDate(end) : 'не выбрана'}`"
						@click="toggle('end')"
					>
						{{ end ? shortDate(end) : optional ? 'Любая' : 'Выбрать дату' }}
					</button>
					<UiIconButton
						v-if="optional && end"
						class="date-field__clear"
						type="button"
						icon="x"
						size="sm"
						label="Очистить дату окончания"
						@click="clearDate('end')"
					/>
				</div>
				<slot name="end-time" />
			</div>
		</div>
		<UiPopover
			v-if="picking"
			:key="picking"
			:open="true"
			:anchor="picking === 'start' ? startButton : endButton"
			:min-width="300"
			@close="picking = undefined"
		>
			<section
				:id="calendarId"
				@keydown.up.stop
				@keydown.down.stop
				aria-label="Выбор периода"
			>
				<div class="calendar__label" aria-live="polite">
					{{ picking === 'start' ? 'Дата начала' : 'Дата окончания' }}
				</div>
				<UiCalendarMonth
					:initial-day="
						picking === 'end' && end ? end : start || end || today()
					"
					:start="start"
					:end="unbounded ? undefined : end || undefined"
					:min="picking === 'end' ? start : undefined"
					:max="optional && picking === 'start' ? end : undefined"
					:preview-end="picking === 'end' && !end"
					auto-focus
					@pick="pick"
				/>
			</section>
		</UiPopover>
	</div>
</template>
<style scoped>
.dates,
.group {
	display: grid;
	gap: 16px;
}
.group {
	gap: 8px;
}
.label {
	font: var(--type-label);
	letter-spacing: var(--tracking-label);
	text-transform: uppercase;
	color: var(--text-muted);
}
.head {
	display: flex;
	align-items: center;
	gap: 8px;
	justify-content: space-between;
}
.pair {
	display: grid;
	gap: 8px;
}
.pair--time {
	grid-template-columns: minmax(0, 1fr) minmax(100px, 0.6fr);
}
.date-field {
	position: relative;
}
.date-field__clear {
	position: absolute;
	right: 2px;
	top: 50%;
	transform: translateY(-50%);
}
.date-field:has(.date-field__clear) .day {
	padding-right: 36px;
}
.day {
	width: 100%;
	height: var(--form-control-height);
	border: 1px solid var(--border-default);
	background: var(--surface-card);
	color: var(--text-body);
	cursor: pointer;
	border-radius: var(--radius-sm);
	padding: 0 12px;
	text-align: left;
	font: var(--type-body);
}
.day.invalid {
	border-color: var(--danger-text);
}
.day[aria-expanded='true'] {
	border-color: var(--border-strong);
}
.calendar__label {
	text-align: center;
	font: var(--type-caption);
	color: var(--text-muted);
}
</style>
