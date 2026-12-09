<script setup lang="ts">
import { computed, ref } from 'vue'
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

const { initialDay, start, end, min, max } = defineProps<{
	initialDay: Day
	start?: Day
	end?: Day
	min?: Day
	max?: Day
}>()
const emit = defineEmits<{ pick: [day: Day] }>()
const WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']
const month = ref(initialDay)
const weeks = computed(() => monthWeeks(month.value))
const isOff = (day: Day) =>
	!!((min && compareDays(day, min) < 0) || (max && compareDays(day, max) > 0))
const cellClass = (day: Day) => ({
	'date-range__day--start': day === start,
	'date-range__day--end': day === end,
	'date-range__day--in':
		start && end && compareDays(day, start) > 0 && compareDays(day, end) < 0,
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
				@click="month = shiftMonth(month, -1)"
			>
				<UiIcon name="chevron-left" :size="18" />
			</button>
			<span class="date-range__month">{{ formatMonth(month) }}</span>
			<button
				class="date-range__step"
				type="button"
				aria-label="Следующий месяц"
				@click="month = shiftMonth(month, 1)"
			>
				<UiIcon name="chevron-right" :size="18" />
			</button>
		</div>

		<div class="date-range__grid">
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
						:aria-label="formatDay(day)"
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
