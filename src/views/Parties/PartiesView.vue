<script setup lang="ts">
import { interfacePages as pages } from '../../interface/application'
import { Temporal } from '@js-temporal/polyfill'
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
import UiRowMenu, { type RowMenuItem } from '../../components/ui/UiRowMenu.vue'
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
const clearing = ref<Party>()
const loading = ref(true)
const failed = ref(false)
const opening = ref(false)
const blocked = computed(() => partiesStore.busy || opening.value)

const onClear = async () => {
	const party = clearing.value
	if (!party || partiesStore.busy) return
	try {
		if (await partiesStore.reset(party)) {
			clearing.value = undefined
			toastStore.show('Пати очищена', party.name)
		}
	} catch (e) {
		toastStore.error(e)
	}
}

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
		start: dateOf(party.startsAt),
		end: dateOf(party.endsAt),
		menu: menuOf(party),
	})),
)

const dateOf = (iso: string) =>
	Temporal.PlainDate.from(dayOf(iso)).toLocaleString('ru-RU', {
		day: '2-digit',
		month: '2-digit',
		year: 'numeric',
	})

function menuOf(party: Party): RowMenuItem[] {
	return [
		{
			label: 'Открыть',
			icon: 'arrow-right',
			select: () => onOpen(party, meta(party)),
		},
		...(party.role === 'admin'
			? [
					{
						label: 'Изменить',
						icon: 'pencil',
						select: () => {
							editing.value = { party }
						},
					},
					{
						label: 'Очистить пати',
						icon: 'rotate-ccw',
						danger: true,
						select: () => {
							clearing.value = party
						},
					},
					{
						label: 'Удалить пати',
						icon: 'trash-2',
						danger: true,
						select: () => {
							removing.value = party
						},
					},
				]
			: []),
	]
}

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
	if (blocked.value) return
	opening.value = true
	try {
		await partiesStore.select(party)
		await router.push({ name: RouteName.Home })
		if (!party.current)
			toastStore.show(`Пати: ${party.name}`, facts.join('\n'), 'info')
	} catch (e) {
		toastStore.error(e)
	} finally {
		opening.value = false
	}
}

const load = async () => {
	loading.value = true
	failed.value = false
	try {
		await partiesStore.load()
	} catch (e) {
		failed.value = true
		toastStore.error(e)
	} finally {
		loading.value = false
	}
}

onMounted(load)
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
					<UiPageTitle :location="pages.parties" />
					<UiButton
						variant="outline"
						icon="plus"
						:disabled="blocked"
						@click="editing = {}"
						>Новая пати</UiButton
					>
				</div>

				<div
					class="table"
					role="table"
					aria-label="Мои пати"
					:aria-busy="loading"
				>
					<div class="row row--head" role="row">
						<span role="columnheader">Название</span>
						<span role="columnheader">Состояние</span>
						<span role="columnheader">Роль</span>
						<span class="number" role="columnheader">Участников</span>
						<span role="columnheader">Начало</span>
						<span role="columnheader">Окончание</span>
					</div>
					<div v-if="loading" class="empty" role="status">Загрузка пати…</div>
					<div v-else-if="failed" class="empty" role="status">
						<span>Не удалось загрузить пати</span>
						<UiButton variant="outline" size="sm" @click="load"
							>Повторить загрузку</UiButton
						>
					</div>
					<template v-else>
						<UiRowMenu
							v-for="item in items"
							:key="item.party.id"
							class="row row--body"
							role="row"
							:items="item.menu"
							:label="`Действия с пати «${item.party.name}»`"
							:disabled="blocked"
							@click="onOpen(item.party, item.meta)"
						>
							<span class="name" role="cell">
								<button
									type="button"
									class="name__button"
									:disabled="blocked"
									@click.stop="onOpen(item.party, item.meta)"
								>
									{{ item.party.name }}
								</button>
							</span>
							<span role="cell"
								><UiBadge :tone="item.state.tone">{{
									item.state.label
								}}</UiBadge></span
							>
							<span role="cell"
								><UiBadge tone="navy">{{
									item.party.role === 'admin' ? 'админ' : 'игрок'
								}}</UiBadge></span
							>
							<span class="number" role="cell">{{
								item.party.membersCount
							}}</span>
							<span class="date" role="cell">{{ item.start }}</span>
							<span class="date" role="cell">{{ item.end }}</span>
						</UiRowMenu>
						<div v-if="!items.length" class="empty" role="status">
							У вас пока нет пати
						</div>
					</template>
				</div>
			</div>
		</div>

		<ConfirmDialog
			:location="pages.parties.children.remove"
			:open="!!removing"
			:title="`Удалить пати «${removing?.name ?? ''}»?`"
			text="Пати будет удалена вместе со всеми каталогами, участниками, ресурсами, играми и историей. Восстановить её нельзя."
			:busy="partiesStore.busy"
			hold
			@close="removing = undefined"
			@confirm="onRemove"
		/>

		<ConfirmDialog
			:location="pages.parties.children.clear"
			:open="!!clearing"
			:title="`Очистить пати «${clearing?.name ?? ''}»?`"
			text="У всех участников исчезнут ресурсы, игры, списки желаемого, таймеры, оценки, отзывы, статистика и история. Очки вернутся к стартовым значениям. Участники, настройки, каталоги и пункты колеса сохранятся. Отменить очистку нельзя."
			ok-label="Очистить пати"
			:busy="partiesStore.busy"
			hold
			@close="clearing = undefined"
			@confirm="onClear"
		/>

		<FormDialog
			:location="
				editing?.party
					? pages.parties.children.edit
					: pages.parties.children.create
			"
			:open="editing !== undefined"
			:title="editing?.party ? `Изменить «${editing.party.name}»` : undefined"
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
	width: 100%;
	max-width: var(--container-max);
	padding: var(--space-12) var(--space-8);
	margin: 0 auto;
}

.table {
	overflow: hidden;
	background: var(--surface-card);
	border: 1px solid var(--border-subtle);
	border-radius: var(--radius-lg);
	box-shadow: var(--shadow-1);
}

.row {
	display: grid;
	grid-template-columns: minmax(0, 1fr) 100px 76px 100px 100px 100px;
	gap: var(--space-4);
	align-items: center;
	padding: var(--space-4) var(--space-16) var(--space-4) var(--space-5);
}

.row--head {
	font: var(--type-label);
	letter-spacing: var(--tracking-label);
	text-transform: uppercase;
	color: var(--text-muted);
	background: var(--surface-sunken);
}

.row--body {
	min-height: var(--space-16);
	font: var(--type-body-sm);
	color: var(--text-body);
	border-top: 1px solid var(--border-subtle);
	cursor: pointer;
}

.row--body:hover,
.row--body:focus-within {
	background: var(--surface-sunken);
}

.name {
	min-width: 0;
}

.name__button {
	padding: 0;
	font: 600 var(--fs-16) / var(--lh-normal) var(--font-body);
	text-align: left;
	overflow-wrap: anywhere;
	color: var(--text-strong);
	background: transparent;
	border: 0;
	border-radius: var(--radius-xs);
	cursor: pointer;
}

.name__button:disabled {
	cursor: not-allowed;
}

.number {
	text-align: right;
	font-variant-numeric: tabular-nums;
}

.date {
	font: var(--type-mono);
	white-space: nowrap;
	color: var(--text-muted);
}

.empty {
	display: flex;
	align-items: center;
	justify-content: center;
	gap: var(--space-4);
	padding: var(--space-8);
	font: var(--type-body-sm);
	color: var(--text-muted);
}
</style>
