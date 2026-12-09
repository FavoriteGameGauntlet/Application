<script setup lang="ts">
import { computed, ref, useId, useTemplateRef } from 'vue'
import {
	PERIOD_PRESETS,
	compareDays,
	countDays,
	formatDay,
	joinPeriod,
	splitPeriod,
	today,
	type Day,
} from '../../utils/calendar'
import { plural } from '../../utils/plural'
import UiCalendarMonth from './UiCalendarMonth.vue'
import UiIcon from './UiIcon.vue'
import UiPopover from './UiPopover.vue'

type Props = {
	label?: string
	hint?: string
}

const { label } = defineProps<Props>()

/** «2026-11-01/2026-11-30» */
const model = defineModel<string>({ default: '' })

const id = useId()

const period = computed(
	() =>
		splitPeriod(model.value) ?? {
			start: today(),
			end: PERIOD_PRESETS[0].end(today()),
		},
)

const days = computed(() => countDays(period.value))

const daysText = computed(
	() => `${days.value} ${plural(days.value, ['день', 'дня', 'дней'])}`,
)

const set = (start: Day, end: Day) => {
	model.value = joinPeriod({ start, end })
}

/** the end the field is picking, undefined while the calendar is closed */
const picking = ref<'start' | 'end'>()

const startButton = useTemplateRef<HTMLElement>('startButton')
const endButton = useTemplateRef<HTMLElement>('endButton')

const anchor = computed(() =>
	picking.value === 'end' ? endButton.value : startButton.value,
)

const toggle = (end: 'start' | 'end') => {
	if (picking.value === end) {
		picking.value = undefined

		return
	}

	picking.value = end
}

const pick = (day: Day) => {
	const { start, end } = period.value

	if (picking.value === 'start') {
		set(day, compareDays(day, end) > 0 ? day : end)
	} else {
		set(start, day)
	}

	picking.value = undefined
}

const isPreset = (end: (start: Day) => Day) =>
	end(period.value.start) === period.value.end
</script>

<template>
	<div class="date-range" role="group" :aria-label="label">
		<div class="date-range__head">
			<span class="date-range__label">{{ label }}</span>
			<span class="date-range__count">{{ daysText }}</span>
		</div>

		<div class="date-range__fields">
			<span :id="`${id}-start`" class="date-range__end">Первый день</span>
			<span></span>
			<span :id="`${id}-end`" class="date-range__end">Последний день</span>

			<button
				ref="startButton"
				class="date-range__field"
				:class="{ 'date-range__field--on': picking === 'start' }"
				type="button"
				aria-haspopup="dialog"
				:aria-labelledby="`${id}-start`"
				@click="toggle('start')"
			>
				<UiIcon name="calendar" :size="18" color="var(--text-muted)" />
				{{ formatDay(period.start) }}
			</button>

			<span class="date-range__dash" aria-hidden="true">—</span>

			<button
				ref="endButton"
				class="date-range__field"
				:class="{ 'date-range__field--on': picking === 'end' }"
				type="button"
				aria-haspopup="dialog"
				:aria-labelledby="`${id}-end`"
				@click="toggle('end')"
			>
				<UiIcon name="calendar" :size="18" color="var(--text-muted)" />
				{{ formatDay(period.end) }}
			</button>
		</div>

		<div
			class="date-range__presets"
			role="radiogroup"
			aria-label="Быстрый выбор"
		>
			<button
				v-for="preset in PERIOD_PRESETS"
				:key="preset.key"
				class="date-range__preset"
				:class="{
					'date-range__preset--on': isPreset(preset.end),
				}"
				type="button"
				role="radio"
				:aria-checked="isPreset(preset.end)"
				@click="set(period.start, preset.end(period.start))"
			>
				{{ preset.label }}
			</button>
		</div>

		<span v-if="hint" class="date-range__hint">{{ hint }}</span>

		<UiPopover
			:open="picking !== undefined"
			:anchor
			:min-width="300"
			@close="picking = undefined"
		>
			<UiCalendarMonth
				v-if="picking"
				:key="picking"
				:initial-day="period[picking]"
				:start="period.start"
				:end="period.end"
				:min="picking === 'end' ? period.start : undefined"
				@pick="pick"
			/>
		</UiPopover>
	</div>
</template>

<style scoped>
.date-range {
	display: flex;
	flex-direction: column;
	gap: 8px;
	min-width: 0;
}

.date-range__head {
	display: flex;
	align-items: center;
	gap: 10px;
	min-height: 24px;
}

.date-range__label {
	font: 700 12px / 1 var(--font-display);
	letter-spacing: var(--tracking-label);
	text-transform: uppercase;
	color: var(--text-muted);
}

.date-range__count {
	margin-left: auto;
	font: 500 13px / 1 var(--font-mono);
	color: var(--text-muted);
}

.date-range__fields {
	display: grid;
	grid-template-columns: minmax(0, 1fr) 20px minmax(0, 1fr);
	align-items: center;
	gap: 6px 8px;
}

.date-range__end {
	font: var(--type-body-sm);
	color: var(--text-muted);
}

.date-range__field {
	display: flex;
	align-items: center;
	gap: 8px;
	height: var(--form-control-height);
	padding: 0 14px;
	text-align: left;
	font: var(--type-body);
	color: var(--text-strong);
	background: var(--surface-card);
	border: var(--border-width) solid var(--border-default);
	border-radius: var(--radius-sm);
	cursor: pointer;
}

.date-range__field--on {
	border-color: var(--border-strong);
	box-shadow: var(--shadow-focus);
}

.date-range__dash {
	text-align: center;
	color: var(--text-muted);
}

.date-range__presets {
	display: flex;
	flex-wrap: wrap;
	gap: 6px;
}

.date-range__preset {
	height: 30px;
	padding: 0 12px;
	font: 500 14px / 1 var(--font-body);
	color: var(--text-strong);
	background: var(--surface-sunken);
	border-radius: var(--radius-pill);
	cursor: pointer;
}

.date-range__preset--on {
	background: var(--accent-soft);
	box-shadow: inset 0 0 0 1.5px var(--accent);
}

.date-range__hint {
	font: var(--type-caption);
	color: var(--text-muted);
}
</style>
