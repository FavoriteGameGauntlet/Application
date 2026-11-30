<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import type { Party } from '../../api-facade/contracts'
import AppLogo from '../../components/AppLogo.vue'
import ConfirmDialog from '../../components/ConfirmDialog.vue'
import type { FormField, FormValues } from '../../components/formDialog'
import FormDialog from '../../components/FormDialog.vue'
import TopbarControls from '../../components/TopbarControls.vue'
import UiBadge from '../../components/ui/UiBadge.vue'
import UiButton from '../../components/ui/UiButton.vue'
import UiPageTitle from '../../components/ui/UiPageTitle.vue'
import { RouteName } from '../../router/routeNames'
import { useAuthStore } from '../../stores/authStore'
import { usePartiesStore } from '../../stores/partiesStore'
import { useToastStore } from '../../stores/toastStore'
import {
	PERIOD_PRESETS,
	compareDays,
	dayOf,
	endOfDayIso,
	joinPeriod,
	splitPeriod,
	startOfDayIso,
	today,
} from '../../utils/calendar'
import { formatDate, formatPeriod } from '../../utils/format'
import { nextMemberColor } from '../../utils/memberColor'
import { plural } from '../../utils/plural'

const router = useRouter()
const authStore = useAuthStore()
const partiesStore = usePartiesStore()
const toastStore = useToastStore()
const removing = ref<Party>()

const onRemove = async () => {
	const party = removing.value
	if (!party || partiesStore.busy) return
	try {
		if (await partiesStore.remove(party)) {
			removing.value = undefined
			toastStore.show('Пати удалена', party.name)
		}
	} catch (e) {
		toastStore.error(e)
	}
}

/** a party status is only `active` or `finished`, so a party that has not started yet is told by its start day */
const isUpcoming = (party: Party) =>
	compareDays(dayOf(party.startsAt), today()) > 0

const meta = (party: Party) => {
	const members = `${party.membersCount} ${plural(party.membersCount, ['участник', 'участника', 'участников'])}`

	if (party.status === 'active' && !isUpcoming(party))
		return [members, `до ${formatDate(party.endsAt)}`]

	return [
		members,
		`${formatPeriod(party.startsAt, party.endsAt)}.${new Date(party.endsAt).getFullYear()}`,
	]
}

const stateOf = (party: Party) => {
	if (isUpcoming(party)) return { label: 'скоро', tone: 'neutral' } as const

	return party.status === 'active'
		? ({ label: 'идёт', tone: 'success' } as const)
		: ({ label: 'завершён', tone: 'neutral' } as const)
}

const items = computed(() =>
	partiesStore.list.map((party) => ({
		party,
		meta: meta(party),
		state: stateOf(party),
	})),
)

/** the party that the dialog edits; `{}` is a new one, undefined means the dialog is closed */
const editing = ref<{ party?: Party }>()

const fields = computed<FormField[]>(() => [
	{
		key: 'name',
		label: 'Название',
		required: 'название',
		placeholder: 'Осенний сезон',
	},
	{
		key: 'period',
		label: 'Даты',
		type: 'dates',
	},
	// the creator joins the new party as a member; an existing party keeps its members' colors
	...(editing.value?.party
		? []
		: [
				{
					key: 'color',
					type: 'color' as const,
					label: 'Твой цвет',
					name: authStore.login,
				},
			]),
])

const initial = computed<FormValues>(() => {
	const party = editing.value?.party

	return {
		name: party?.name ?? '',
		// a new party starts today and lasts a month
		period: joinPeriod(
			party
				? { start: dayOf(party.startsAt), end: dayOf(party.endsAt) }
				: { start: today(), end: PERIOD_PRESETS[0].end(today()) },
		),
		color: nextMemberColor([]),
	}
})

const onSave = async (values: FormValues) => {
	const name = String(values.name).trim()
	const period = splitPeriod(String(values.period))

	// the field keeps the end of the period from coming before its start
	if (!period) return

	const startsAt = startOfDayIso(period.start)
	const endsAt = endOfDayIso(period.end)

	const party = editing.value?.party
	const creatorColor = String(values.color ?? '')

	try {
		if (party) {
			await partiesStore.update(party.id, { name, startsAt, endsAt })
		} else {
			await partiesStore.create({ name, startsAt, endsAt, creatorColor })
		}

		toastStore.show(party ? 'Сохранено' : 'Пати создана', name)
		editing.value = undefined
	} catch (e) {
		toastStore.error(e)
	}
}

const onOpen = async (party: Party, facts: string[]) => {
	try {
		await partiesStore.select(party)
	} catch (e) {
		toastStore.error(e)
		return
	}

	await router.push({ name: RouteName.Home })

	if (!party.current)
		toastStore.show(`Пати: ${party.name}`, facts.join('\n'), 'info')
}

onMounted(async () => {
	try {
		await partiesStore.load()
	} catch (e) {
		toastStore.error(e)
	}
})
</script>

<template>
	<div class="parties">
		<header class="topbar">
			<AppLogo :height="32" />
			<div class="topbar__spacer"></div>
			<TopbarControls />
		</header>

		<div class="scroll">
			<div class="content">
				<div class="head">
					<UiPageTitle>Мои пати</UiPageTitle>
					<UiButton variant="outline" icon="plus" @click="editing = {}"
						>Новая пати</UiButton
					>
				</div>

				<div v-for="item in items" :key="item.party.id" class="card">
					<span
						class="card__accent"
						:class="{ 'card__accent--on': item.party.current }"
					></span>

					<span class="hex" :class="{ 'hex--on': item.party.current }">
						{{ item.party.name[0] }}
					</span>

					<div class="card__info">
						<span class="card__head">
							<span class="card__name">{{ item.party.name }}</span>
							<UiBadge :tone="item.state.tone">
								{{ item.state.label }}
							</UiBadge>
							<UiBadge tone="navy">
								{{ item.party.role === 'admin' ? 'админ' : 'игрок' }}
							</UiBadge>
						</span>
						<span class="card__meta">
							<span v-for="fact in item.meta" :key="fact">{{ fact }}</span>
						</span>
					</div>

					<UiButton
						v-if="item.party.role === 'admin'"
						variant="ghost"
						@click="editing = { party: item.party }"
					>
						Изменить
					</UiButton>

					<UiButton
						v-if="item.party.role === 'admin'"
						variant="ghost"
						icon="trash-2"
						:disabled="partiesStore.busy"
						:aria-label="`Удалить пати «${item.party.name}»`"
						:title="`Удалить пати «${item.party.name}»`"
						@click="removing = item.party"
					/>

					<UiButton
						:variant="item.party.current ? 'primary' : 'outline'"
						@click="onOpen(item.party, item.meta)"
					>
						Открыть
					</UiButton>
				</div>
			</div>
		</div>

		<ConfirmDialog
			:open="!!removing"
			:title="`Удалить пати «${removing?.name ?? ''}»?`"
			text="Пати будет удалена вместе со всеми каталогами, участниками, ресурсами, играми и историей. Восстановить её нельзя."
			:busy="partiesStore.busy"
			@close="removing = undefined"
			@confirm="onRemove"
		/>

		<FormDialog
			:open="editing !== undefined"
			:title="
				editing?.party ? `Изменить «${editing.party.name}»` : 'Новая пати'
			"
			:submit-label="editing?.party ? 'Сохранить' : 'Создать'"
			:width="480"
			:sections="[{ fields }]"
			:initial
			@close="editing = undefined"
			@save="onSave"
		/>
	</div>
</template>

<style scoped>
.parties {
	display: flex;
	flex-direction: column;
	height: 100%;
	min-width: 1100px;
	background: var(--surface-page);
}

.topbar {
	position: relative;
	z-index: 10;
	display: flex;
	flex: none;
	align-items: center;
	gap: 12px;
	height: var(--topbar-h);
	padding: 0 24px;
	background: var(--surface-card);
	border-bottom: 1px solid var(--border-subtle);
}

.head {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 16px;
}

.topbar__spacer {
	flex: 1;
}

.scroll {
	flex: 1;
	min-height: 0;
	overflow: auto;
}

.content {
	display: flex;
	flex-direction: column;
	gap: 16px;
	box-sizing: border-box;
	max-width: 760px;
	padding: 48px 32px;
	margin: 0 auto;
}

.card {
	position: relative;
	display: flex;
	align-items: center;
	gap: 16px;
	padding: 16px 20px;
	background: var(--surface-card);
	border: 1px solid var(--border-subtle);
	border-radius: var(--radius-lg);
	box-shadow: var(--shadow-1);
}

.card__accent {
	position: absolute;
	top: 0;
	left: 20px;
	width: 40px;
	height: 4px;
	background: transparent;
	border-radius: 0 0 2px 2px;
}

.card__accent--on {
	background: var(--accent);
}

.hex {
	display: flex;
	flex: none;
	align-items: center;
	justify-content: center;
	width: 48px;
	height: 53px;
	font: 800 20px / 1 var(--font-display);
	color: var(--text-strong);
	background: var(--surface-sunken);
	clip-path: var(--hex-clip);
}

.hex--on {
	color: var(--text-on-accent);
	background: var(--accent);
}

.card__info {
	display: flex;
	flex: 1;
	flex-direction: column;
	gap: 6px;
	min-width: 0;
}

.card__head {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 8px;
}

.card__name {
	font: var(--type-h4);
	letter-spacing: var(--tracking-display);
	text-transform: uppercase;
	color: var(--text-strong);
}

.card__meta {
	display: flex;
	flex-direction: column;
	gap: 2px;
	font: var(--type-body-sm);
	color: var(--text-muted);
}
</style>
