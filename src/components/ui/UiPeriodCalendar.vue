<script setup lang="ts">
import { ref, useId, useTemplateRef, watch } from 'vue'
import { shortDate, today } from '../../utils/calendar'
import UiCalendarMonth from './UiCalendarMonth.vue'
import UiPopover from './UiPopover.vue'
import UiButton from './UiButton.vue'

const { optional, unbounded, orderInvalid, popover } = defineProps<{
	optional?: boolean
	popover?: boolean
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
const onEscape = (event: KeyboardEvent) => {
	if (!picking.value) return
	event.stopPropagation()
	closeCalendar()
}
const leaveDates = (event: FocusEvent) => {
	if (popover) return
	if (
		event.relatedTarget instanceof Node &&
		!(event.currentTarget as HTMLElement).contains(event.relatedTarget)
	)
		picking.value = undefined
}
</script>
<template>
	<div class="dates" @keydown.esc="onEscape" @focusout="leaveDates">
		<div class="group">
			<span class="label">Дата начала</span>
			<div class="pair" :class="{ 'pair--time': $slots['start-time'] }">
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
				<slot name="end-time" />
			</div>
		</div>
		<component
			:is="popover ? UiPopover : 'div'"
			v-if="picking"
			:key="popover ? picking : 'inline'"
			v-bind="
				popover
					? {
							open: true,
							anchor: picking === 'start' ? startButton : endButton,
							minWidth: 300,
							onClose: () => (picking = undefined),
						}
					: { class: 'calendar-inline' }
			"
		>
			<section
				:id="calendarId"
				class="calendar"
				:class="{ 'calendar--inline': !popover }"
				@keydown.up.stop
				@keydown.down.stop
				aria-label="Выбор периода"
			>
				<div class="calendar__label" aria-live="polite">
					{{ picking === 'start' ? 'Дата начала' : 'Дата окончания' }}
				</div>
				<UiCalendarMonth
					:key="picking"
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
				<UiButton
					v-if="optional && (picking === 'start' ? start : end)"
					variant="ghost"
					full-width
					type="button"
					@click="pick('')"
					>Убрать дату</UiButton
				>
			</section>
		</component>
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
.day {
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
.calendar-inline {
	display: grid;
}
.calendar--inline {
	justify-self: center;
	width: min(100%, 310px);
	padding: 8px;
	border: 1px solid var(--border-default);
	border-radius: var(--radius-md);
	box-shadow: var(--shadow-2);
}
.calendar__label {
	text-align: center;
	font: var(--type-caption);
	color: var(--text-muted);
}
</style>
