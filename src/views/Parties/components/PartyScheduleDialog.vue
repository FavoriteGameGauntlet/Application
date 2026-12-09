<script setup lang="ts">
import { nameMaxLength } from '../../../constants/nameLimits'
import { computed, ref, useId, useTemplateRef } from 'vue'
import { Temporal } from '@js-temporal/polyfill'
import type { Party } from '../../../api-facade/contracts'
import ColorPicker from '../../../components/ColorPicker.vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiCalendarMonth from '../../../components/ui/UiCalendarMonth.vue'
import UiDialog from '../../../components/ui/UiDialog.vue'
import UiInput from '../../../components/ui/UiInput.vue'
import UiSwitch from '../../../components/ui/UiSwitch.vue'
import { interfacePages } from '../../../interface/application'
import { useAuthStore } from '../../../stores/authStore'
import { usePartiesStore } from '../../../stores/partiesStore'
import { useToastStore } from '../../../stores/toastStore'
import {
	dayOf,
	timeOf,
	shortDate,
	today,
	PERIOD_PRESETS,
} from '../../../utils/calendar'
import { isMemberColor, nextMemberColor } from '../../../utils/memberColor'

const { party } = defineProps<{ party?: Party }>()
const emit = defineEmits<{ close: [] }>()
const locations = interfacePages.parties.children
const store = usePartiesStore()
const auth = useAuthStore()
const toast = useToastStore()
const name = ref(party?.name ?? '')
const color = ref(nextMemberColor([]))
const start = ref(party ? dayOf(party.startsAt) : today())
const end = ref(
	party
		? party.endsAt
			? dayOf(party.endsAt)
			: start.value
		: PERIOD_PRESETS[0].end(start.value),
)
const startTime = ref(party ? timeOf(party.startsAt) : '00:00')
const endTime = ref(party?.endsAt ? timeOf(party.endsAt) : '23:59')
const unbounded = ref(party?.endsAt === null)
const saving = ref(false)
const picking = ref<'start' | 'end'>()
const calendarId = useId()
const startButton = useTemplateRef<HTMLButtonElement>('startButton')
const endButton = useTemplateRef<HTMLButtonElement>('endButton')
const toggle = (which: 'start' | 'end') => {
	picking.value = picking.value === which ? undefined : which
}
const setUnbounded = (value: boolean) => {
	unbounded.value = value
	if (value && picking.value === 'end') picking.value = 'start'
}
const closeCalendar = () => {
	const trigger = picking.value === 'end' ? endButton : startButton
	picking.value = undefined
	trigger.value?.focus()
}
const pick = (day: string) => {
	if (picking.value === 'start') {
		start.value = day
		if (!unbounded.value) {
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
	if (
		event.relatedTarget instanceof Node &&
		!(event.currentTarget as HTMLElement).contains(event.relatedTarget)
	)
		picking.value = undefined
}
const time24 = (text: string) => {
	const match = /^(\d{1,2}):?(\d{2})$/.exec(text)
	if (!match || Number(match[1]) > 23 || Number(match[2]) > 59) return undefined
	return match[1].padStart(2, '0') + ':' + match[2]
}
const instant = (day: string, input: string, previous?: string | null) => {
	const time = time24(input)
	if (!day || !time) return undefined
	// Renaming must preserve the offset and sub-minute precision of an existing instant.
	if (previous && dayOf(previous) === day && timeOf(previous) === time)
		return previous
	try {
		return Temporal.PlainDateTime.from(`${day}T${time}`)
			.toZonedDateTime(Temporal.Now.timeZoneId(), { disambiguation: 'reject' })
			.toInstant()
			.toString()
	} catch {
		return undefined
	}
}
const startsAt = computed(() =>
	instant(start.value, startTime.value, party?.startsAt),
)
const endsAt = computed(() =>
	unbounded.value ? null : instant(end.value, endTime.value, party?.endsAt),
)
const orderInvalid = computed(
	() =>
		!!startsAt.value &&
		!!endsAt.value &&
		Temporal.Instant.compare(endsAt.value, startsAt.value) <= 0,
)
const problem = computed(() => {
	if (!name.value.trim()) return 'Заполните название'
	if (!time24(startTime.value)) return 'Укажите время начала в формате ЧЧ:ММ'
	if (!startsAt.value) return 'Укажите местное время начала'
	if (!unbounded.value && !end.value) return 'Выберите дату окончания'
	if (!unbounded.value && !time24(endTime.value))
		return 'Укажите время окончания в формате ЧЧ:ММ'
	if (endsAt.value === undefined) return 'Укажите местное время окончания'
	if (orderInvalid.value) return 'Окончание должно быть позже начала'
	if (!party && !isMemberColor(color.value)) return 'Укажите цвет участника'
	return ''
})
const close = () => {
	if (!saving.value) emit('close')
}
const save = async () => {
	if (
		problem.value ||
		saving.value ||
		!startsAt.value ||
		endsAt.value === undefined
	)
		return
	const input = {
		name: name.value.trim(),
		startsAt: startsAt.value,
		endsAt: endsAt.value,
	}
	saving.value = true
	try {
		if (party) await store.update(party.id, input)
		else await store.create({ ...input, creatorColor: color.value })
		toast.show(party ? 'Сохранено' : 'Пати создана', input.name)
		emit('close')
	} catch (e) {
		toast.error(e)
	} finally {
		saving.value = false
	}
}
</script>
<template>
	<UiDialog
		as-form
		:location="party ? locations.edit : locations.create"
		:title="party ? `Изменить «${party.name}»` : undefined"
		@close="close"
		@submit="save"
	>
		<div class="schedule">
			<UiInput
				v-model="name"
				label="Название"
				placeholder="Осенний сезон"
				:max-length="nameMaxLength"
				auto-focus
				compact
			/>
			<div class="dates" @keydown.esc="onEscape" @focusout="leaveDates">
				<div class="group">
					<span class="label">Дата начала</span>
					<div class="pair">
						<button
							ref="startButton"
							class="day"
							type="button"
							:aria-controls="picking ? calendarId : undefined"
							:aria-expanded="picking === 'start'"
							:aria-label="`Дата начала: ${shortDate(start)}`"
							@click="toggle('start')"
						>
							{{ shortDate(start) }}
						</button>
						<UiInput
							v-model="startTime"
							numeric
							maxlength="5"
							autocomplete="off"
							placeholder="ЧЧ:ММ"
							@blur="startTime = time24(startTime) ?? startTime"
							aria-label="Время начала"
							:invalid="!time24(startTime)"
							:aria-invalid="!time24(startTime)"
							compact
						/>
					</div>
				</div>
				<div class="group">
					<div class="head">
						<span class="label">Дата окончания</span
						><UiSwitch
							:model-value="unbounded"
							label="Без окончания"
							@update:model-value="setUnbounded"
						/>
					</div>
					<div v-if="!unbounded" class="pair">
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
							{{ end ? shortDate(end) : 'Выбрать дату' }}
						</button>
						<UiInput
							v-model="endTime"
							numeric
							maxlength="5"
							autocomplete="off"
							placeholder="ЧЧ:ММ"
							@blur="endTime = time24(endTime) ?? endTime"
							aria-label="Время окончания"
							:invalid="orderInvalid || !time24(endTime)"
							:aria-invalid="orderInvalid || !time24(endTime)"
							compact
						/>
					</div>
				</div>
				<section
					v-if="picking"
					:id="calendarId"
					class="calendar"
					aria-label="Выбор периода"
				>
					<div class="calendar__label" aria-live="polite">
						{{ picking === 'start' ? 'Дата начала' : 'Дата окончания' }}
					</div>
					<UiCalendarMonth
						:key="picking"
						:initial-day="picking === 'end' && end ? end : start"
						:start="start"
						:end="unbounded ? undefined : end || undefined"
						:min="picking === 'end' ? start : undefined"
						:preview-end="picking === 'end' && !end"
						auto-focus
						@pick="pick"
					/>
				</section>
			</div>
			<ColorPicker
				v-if="!party"
				v-model="color"
				label="Твой цвет"
				:name="auth.login"
				:invalid="!isMemberColor(color)"
			/>
		</div>
		<template #footer>
			<span class="problem" role="status">{{ problem }}</span>
			<UiButton type="button" variant="ghost" @click="close" :disabled="saving"
				>Отмена</UiButton
			>
			<UiButton type="submit" :disabled="saving || !!problem">{{
				party ? 'Сохранить' : 'Создать'
			}}</UiButton>
		</template>
	</UiDialog>
</template>
<style scoped>
.schedule,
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
	grid-template-columns: minmax(0, 1fr) minmax(100px, 0.6fr);
	gap: 8px;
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
.calendar {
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
.problem {
	margin-right: auto;
	font: var(--type-caption);
	color: var(--danger-text);
}
</style>
