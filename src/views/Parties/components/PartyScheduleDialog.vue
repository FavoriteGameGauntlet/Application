<script setup lang="ts">
import { nameMaxLength } from '../../../constants/nameLimits'
import { computed, ref } from 'vue'
import { Temporal } from '@js-temporal/polyfill'
import type { Party } from '../../../api-facade/contracts'
import ColorPicker from '../../../components/ColorPicker.vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiPeriodCalendar from '../../../components/ui/UiPeriodCalendar.vue'
import UiDialog from '../../../components/ui/UiDialog.vue'
import UiInput from '../../../components/ui/UiInput.vue'
import UiSwitch from '../../../components/ui/UiSwitch.vue'
import { interfacePages } from '../../../interface/application'
import { useAuthStore } from '../../../stores/authStore'
import { usePartiesStore } from '../../../stores/partiesStore'
import { useToastStore } from '../../../stores/toastStore'
import { dayOf, timeOf, today } from '../../../utils/calendar'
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
		: Temporal.PlainDate.from(start.value)
				.add({ months: 1 })
				.subtract({ days: 1 })
				.toString(),
)
const startTime = ref(party ? timeOf(party.startsAt) : '00:00')
const endTime = ref(party?.endsAt ? timeOf(party.endsAt) : '23:59')
const unbounded = ref(party?.endsAt === null)
const saving = ref(false)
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
				:max-length="nameMaxLength"
				auto-focus
				compact
			/>
			<UiPeriodCalendar
				v-model:start="start"
				v-model:end="end"
				:unbounded
				:order-invalid
			>
				<template #start-time
					><UiInput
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
				/></template>
				<template #end-label
					><UiSwitch v-model="unbounded" label="Без окончания"
				/></template>
				<template #end-time
					><UiInput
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
				/></template>
			</UiPeriodCalendar>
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
.schedule {
	display: grid;
	gap: 16px;
}
.problem {
	margin-right: auto;
	font: var(--type-caption);
	color: var(--danger-text);
}
</style>
