<script setup lang="ts">
import { computed, nextTick, onMounted, ref, useTemplateRef } from 'vue'
import { Temporal } from '@js-temporal/polyfill'
import {
	compareDays,
	dayNumber,
	formatDay,
	formatMonth,
	monthWeeks,
	shiftMonth,
	type Day,
} from '../../utils/calendar'
import UiIcon from './UiIcon.vue'

const { initialDay, start, end, min, max, autoFocus, previewEnd } =
	defineProps<{
		initialDay: Day
		start?: Day
		end?: Day
		min?: Day
		max?: Day
		autoFocus?: boolean
		previewEnd?: boolean
	}>()
const emit = defineEmits<{ pick: [day: Day] }>()
const WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']
const clamp = (day: Day) =>
	min && day < min ? min : max && day > max ? max : day
const cursor = ref(clamp(initialDay))
const weeks = computed(() => monthWeeks(cursor.value))
const grid = useTemplateRef<HTMLElement>('grid')
const hovered = ref<Day>()
const highlightedEnd = computed(
	() => end || (previewEnd ? hovered.value : undefined),
)
const focusDay = () =>
	grid.value?.querySelector<HTMLButtonElement>('[tabindex="0"]')?.focus()
onMounted(() => {
	if (autoFocus) focusDay()
})

function moveMonth(by: number) {
	cursor.value = clamp(shiftMonth(cursor.value, by))
	hovered.value = undefined
}
function moveByKey(event: KeyboardEvent, day: Day) {
	const current = Temporal.PlainDate.from(day)
	let next: Temporal.PlainDate
	switch (event.key) {
		case 'ArrowLeft':
			next = current.subtract({ days: 1 })
			break
		case 'ArrowRight':
			next = current.add({ days: 1 })
			break
		case 'ArrowUp':
			next = current.subtract({ days: 7 })
			break
		case 'ArrowDown':
			next = current.add({ days: 7 })
			break
		case 'Home':
			next = current.subtract({ days: current.dayOfWeek - 1 })
			break
		case 'End':
			next = current.add({ days: 7 - current.dayOfWeek })
			break
		case 'PageUp':
		case 'PageDown':
			next = current.add({
				months: (event.key === 'PageUp' ? -1 : 1) * (event.shiftKey ? 12 : 1),
			})
			break
		default:
			return
	}
	event.preventDefault()
	cursor.value = clamp(next.toString())
	hovered.value = cursor.value
	void nextTick(focusDay)
}
const isOff = (day: Day) =>
	!!((min && compareDays(day, min) < 0) || (max && compareDays(day, max) > 0))
const cellClass = (day: Day) => ({
	'date-range__day--start': day === start,
	'date-range__day--end': day === end,
	'date-range__day--in':
		start &&
		highlightedEnd.value &&
		day > start &&
		(day < highlightedEnd.value ||
			(previewEnd && day === highlightedEnd.value)),
	'date-range__day--off': isOff(day),
})
</script>
<template>
	<div class="date-range__calendar">
		<div class="date-range__nav">
			<button
				class="date-range__step"
				type="button"
				aria-label="Прошлый месяц"
				:disabled="!!min && cursor.slice(0, 7) === min.slice(0, 7)"
				@click="moveMonth(-1)"
			>
				<UiIcon name="chevron-left" :size="18" />
			</button>
			<span class="date-range__month">{{ formatMonth(cursor) }}</span>
			<button
				class="date-range__step"
				type="button"
				aria-label="Следующий месяц"
				:disabled="!!max && cursor.slice(0, 7) === max.slice(0, 7)"
				@click="moveMonth(1)"
			>
				<UiIcon name="chevron-right" :size="18" />
			</button>
		</div>

		<div
			ref="grid"
			class="date-range__grid"
			@pointerleave="hovered = undefined"
		>
			<span v-for="d in WEEKDAYS" :key="d" class="date-range__weekday">{{
				d
			}}</span>
			<template v-for="(week, i) in weeks" :key="i">
				<template v-for="(day, j) in week" :key="j">
					<span v-if="!day"></span>
					<button
						v-else
						class="date-range__day"
						:class="cellClass(day)"
						type="button"
						:disabled="isOff(day)"
						:aria-label="
							[
								formatDay(day),
								day === start && 'начало',
								day === end && 'окончание',
							]
								.filter(Boolean)
								.join(', ')
						"
						:tabindex="day === cursor ? 0 : -1"
						@keydown="moveByKey($event, day)"
						@pointerenter="hovered = day"
						@click="emit('pick', day)"
					>
						{{ dayNumber(day) }}
					</button>
				</template>
			</template>
		</div>
	</div>
</template>
<style scoped>
.date-range__calendar {
	padding: 6px;
}

.date-range__nav {
	display: flex;
	align-items: center;
	justify-content: space-between;
	padding-bottom: 4px;
}

.date-range__step {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	width: 32px;
	height: 32px;
	color: var(--text-muted);
	border-radius: var(--radius-sm);
	cursor: pointer;
}

.date-range__step:disabled {
	opacity: 0.45;
	cursor: default;
}

.date-range__month {
	font: 700 13px / 1 var(--font-display);
	letter-spacing: var(--tracking-label);
	text-transform: uppercase;
	color: var(--text-strong);
}

.date-range__grid {
	display: grid;
	grid-template-columns: repeat(7, 36px);
	gap: 2px 0;
	justify-content: center;
	text-align: center;
}

.date-range__weekday {
	padding: 6px 0;
	font: 700 11px / 1 var(--font-display);
	letter-spacing: var(--tracking-label);
	text-transform: uppercase;
	color: var(--text-muted);
}

.date-range__day {
	display: flex;
	align-items: center;
	justify-content: center;
	height: 34px;
	font: 500 14px / 1 var(--font-mono);
	color: var(--text-strong);
	cursor: pointer;
}

.date-range__day--in {
	background: var(--accent-soft);
}

.date-range__day--start,
.date-range__day--end {
	font-weight: 700;
	color: var(--text-on-accent);
	background: var(--accent);
}

.date-range__day--start {
	border-radius: 6px 0 0 6px;
}

.date-range__day--end {
	border-radius: 0 6px 6px 0;
}

.date-range__day--start.date-range__day--end {
	border-radius: 6px;
}

.date-range__day--off {
	color: var(--text-subtle);
	cursor: default;
}
</style>
