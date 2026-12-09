<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { Temporal } from '@js-temporal/polyfill'
import type { Party } from '../../../api-facade/contracts'
import ColorPicker from '../../../components/ColorPicker.vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiCalendarMonth from '../../../components/ui/UiCalendarMonth.vue'
import UiDialog from '../../../components/ui/UiDialog.vue'
import UiInput from '../../../components/ui/UiInput.vue'
import UiPopover from '../../../components/ui/UiPopover.vue'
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
	party?.endsAt ? dayOf(party.endsAt) : PERIOD_PRESETS[0].end(start.value),
)
const startTime = ref(party ? timeOf(party.startsAt) : '00:00')
const endTime = ref(party?.endsAt ? timeOf(party.endsAt) : '23:59')
const unbounded = ref(party?.endsAt === null)
const saving = ref(false)
const picking = ref<'start' | 'end'>()
const startButton = useTemplateRef<HTMLButtonElement>('startButton')
const endButton = useTemplateRef<HTMLButtonElement>('endButton')
const toggle = (which: 'start' | 'end') => {
	picking.value = picking.value === which ? undefined : which
}
const pick = (day: string) => {
	if (picking.value === 'start') start.value = day
	else end.value = day
	picking.value = undefined
}
const instant = (day: string, time: string, previous?: string | null) => {
	if (!time) return undefined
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
	if (!startsAt.value) return 'Укажите местное время начала'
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
				maxlength="255"
				auto-focus
				compact
			/>
			<div class="group">
				<span class="label">Дата начала</span>
				<div class="pair">
					<button
						ref="startButton"
						class="day"
						type="button"
						aria-haspopup="dialog"
						:aria-expanded="picking === 'start'"
						:aria-label="`Дата начала: ${shortDate(start)}`"
						@click="toggle('start')"
					>
						{{ shortDate(start) }}
					</button>
					<UiInput
						type="time"
						v-model="startTime"
						aria-label="Время начала"
						compact
					/>
				</div>
			</div>
			<div class="group">
				<div class="head">
					<span class="label">Дата окончания</span
					><UiSwitch
						v-model="unbounded"
						label="Без окончания"
						@update:model-value="picking = undefined"
					/>
				</div>
				<div v-if="!unbounded" class="pair">
					<button
						ref="endButton"
						class="day"
						:class="{ invalid: orderInvalid }"
						type="button"
						aria-haspopup="dialog"
						:aria-expanded="picking === 'end'"
						:aria-label="`Дата окончания: ${shortDate(end)}`"
						@click="toggle('end')"
					>
						{{ shortDate(end) }}
					</button>
					<UiInput
						type="time"
						v-model="endTime"
						aria-label="Время окончания"
						:invalid="orderInvalid"
						compact
					/>
				</div>
				<div v-if="!unbounded" class="presets">
					<button
						v-for="preset in PERIOD_PRESETS"
						type="button"
						:key="preset.key"
						@click="end = preset.end(start)"
					>
						{{ preset.label }}
					</button>
				</div>
			</div>
			<ColorPicker
				v-if="!party"
				v-model="color"
				label="Твой цвет"
				:name="auth.login"
				:invalid="!isMemberColor(color)"
			/>
			<UiPopover
				:open="!!picking"
				:anchor="picking === 'start' ? startButton : endButton"
				:min-width="300"
				@close="picking = undefined"
			>
				<UiCalendarMonth
					v-if="picking"
					:key="picking"
					:initial-day="picking === 'start' ? start : end"
					:start="picking === 'start' ? start : end"
					@pick="pick"
				/>
			</UiPopover>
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
.head,
.presets {
	display: flex;
	align-items: center;
	gap: 8px;
}
.head {
	justify-content: space-between;
}
.pair {
	display: grid;
	grid-template-columns: minmax(0, 1fr) minmax(100px, 0.6fr);
	gap: 8px;
}
.day,
.presets button {
	border: 1px solid var(--border-default);
	background: var(--surface-card);
	color: var(--text-body);
	cursor: pointer;
}
.day {
	border-radius: var(--radius-sm);
	padding: 0 12px;
	text-align: left;
	font: var(--type-body);
}
.day.invalid {
	border-color: var(--danger-text);
}
.presets button {
	border-radius: var(--radius-pill);
	padding: 4px 10px;
	font: var(--type-caption);
}
.problem {
	margin-right: auto;
	font: var(--type-caption);
	color: var(--danger-text);
}
</style>
