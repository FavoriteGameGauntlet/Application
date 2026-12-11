<script setup lang="ts">
import { interfacePages as pages } from '../../interface/application'
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import type { Party } from '../../api-facade/contracts'
import AppLogo from '../../components/AppLogo.vue'
import ConfirmDialog from '../../components/ConfirmDialog.vue'
import PartyScheduleDialog from './components/PartyScheduleDialog.vue'
import TopbarControls from '../../components/TopbarControls.vue'
import UiBadge from '../../components/ui/UiBadge.vue'
import UiButton from '../../components/ui/UiButton.vue'
import ListHead from '../../components/ListHead.vue'
import UiRowMenu, { type RowMenuItems } from '../../components/ui/UiRowMenu.vue'
import { RouteName } from '../../router/routeNames'
import { useAuthStore } from '../../stores/authStore'
import { usePartiesStore } from '../../stores/partiesStore'
import { useToastStore } from '../../stores/toastStore'
import { dayOf, timeOf, shortDate } from '../../utils/calendar'
import { formatDate, formatPeriod } from '../../utils/format'
import { plural } from '../../utils/plural'

const router = useRouter()
const authStore = useAuthStore()
const partiesStore = usePartiesStore()
const toastStore = useToastStore()
const removing = ref<Party>()
const clearing = ref<Party>()
const leaving = ref<{ party: Party; note: string }>()
const loading = ref(true)
const failed = ref(false)
const opening = ref(false)
const preparingLeave = ref(false)
const blocked = computed(
	() => partiesStore.busy || opening.value || preparingLeave.value,
)

type LeavePermission = Awaited<ReturnType<typeof partiesStore.leavePermission>>
const leavePermissions = ref<
	Partial<Record<number, LeavePermission | 'checking'>>
>({})

async function checkLeave(party: Party) {
	if (blocked.value || leavePermissions.value[party.id] === 'checking') return
	leavePermissions.value[party.id] = 'checking'
	try {
		leavePermissions.value[party.id] = await partiesStore.leavePermission(
			party.id,
		)
	} catch (error) {
		leavePermissions.value[party.id] = {
			disabledReason: 'Не удалось проверить доступность выхода',
		}
		toastStore.error(error)
	}
}

function leaveReason(party: Party) {
	const permission = leavePermissions.value[party.id]
	if (!permission || permission === 'checking')
		return 'Проверяем доступность выхода'
	return 'disabledReason' in permission ? permission.disabledReason : undefined
}

async function prepareLeave(party: Party) {
	const permission = leavePermissions.value[party.id]
	const login = authStore.login
	if (
		blocked.value ||
		!login ||
		!permission ||
		permission === 'checking' ||
		!('role' in permission)
	)
		return
	preparingLeave.value = true
	try {
		const note =
			permission.role === 'admin'
				? await partiesStore.departureNote(login, party.id)
				: ''
		if (login === authStore.login) leaving.value = { party, note }
	} catch (error) {
		toastStore.error(error)
	} finally {
		preparingLeave.value = false
	}
}

async function onLeave() {
	const party = leaving.value?.party
	if (!party || partiesStore.busy) return
	try {
		if (await partiesStore.leave(party)) {
			leaving.value = undefined
			toastStore.show('Выход из партии', `Ты вышел из партии «${party.name}».`)
		}
	} catch (error) {
		toastStore.error(error)
	}
}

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

const isUpcoming = (party: Party) => Date.parse(party.startsAt) > Date.now()

const meta = (party: Party) => {
	const members = `${party.membersCount} ${plural(party.membersCount, ['участник', 'участника', 'участников'])}`

	if (!party.endsAt) return [members, 'Без окончания']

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
		start: shortDate(dayOf(party.startsAt)),
		end: party.endsAt ? shortDate(dayOf(party.endsAt)) : undefined,
		menu: menuOf(party),
	})),
)

async function confirmDestructive(party: Party, action: 'reset' | 'remove') {
	try {
		const access = await partiesStore.access(party.id)
		if (!access.canWrite) {
			toastStore.show(
				access.paused ? 'Партия окончена' : 'Партия ещё не началась',
				'Только просмотр',
				'info',
			)
			return
		}
		if (action === 'reset') clearing.value = party
		else removing.value = party
	} catch (e) {
		toastStore.error(e)
	}
}

function menuOf(party: Party): RowMenuItems {
	const adminReason =
		party.role === 'admin' ? undefined : 'Только для администратора пати'
	return [
		{
			label: 'Открыть',
			icon: 'arrow-right',
			select: () => onOpen(party, meta(party)),
		},
		{
			label: 'Изменить',
			icon: 'pencil',
			disabledReason: adminReason,
			select: () => {
				editing.value = { party }
			},
		},
		{
			label: 'Выйти из партии',
			icon: 'log-out',
			danger: true,
			disabledReason: leaveReason(party),
			select: () => prepareLeave(party),
		},
		{
			label: 'Очистить пати',
			icon: 'rotate-ccw',
			danger: true,
			separatorBefore: true,
			disabledReason: adminReason,
			select: () => confirmDestructive(party, 'reset'),
		},
		{
			label: 'Удалить пати',
			icon: 'trash-2',
			danger: true,
			disabledReason: adminReason,
			select: () => confirmDestructive(party, 'remove'),
		},
	]
}

/** the party that the dialog edits; `{}` is a new one, undefined means the dialog is closed */
const editing = ref<{ party?: Party }>()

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
				<ListHead
					:location="pages.parties"
					:count="loading || failed ? 0 : items.length"
					add-label="Создать"
					:add-disabled-reason="
						blocked ? 'Дождитесь завершения операции' : undefined
					"
					@add="editing = {}"
				/>

				<div
					class="table"
					role="table"
					:aria-label="pages.parties.label"
					:aria-busy="loading"
				>
					<div class="row row--head" role="row">
						<span role="columnheader">Название</span>
						<span role="columnheader">Роль</span>
						<span role="columnheader">Состояние</span>
						<span role="columnheader">Начало</span>
						<span role="columnheader">Окончание</span>
						<span
							class="actions-heading"
							role="columnheader"
							aria-label="Действия"
						></span>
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
							:disabled-reason="blocked ? 'Выполняется запрос' : undefined"
							show-trigger
							@open="checkLeave(item.party)"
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
								><UiBadge tone="navy">{{
									item.party.role === 'admin' ? 'админ' : 'игрок'
								}}</UiBadge></span
							>
							<span role="cell"
								><UiBadge :tone="item.state.tone">{{
									item.state.label
								}}</UiBadge></span
							>
							<span class="date" role="cell">
								<time :datetime="item.party.startsAt"
									>{{ item.start }}<br />{{ timeOf(item.party.startsAt) }}</time
								>
							</span>
							<span class="date" role="cell">
								<time v-if="item.party.endsAt" :datetime="item.party.endsAt"
									>{{ item.end }}<br />{{ timeOf(item.party.endsAt) }}</time
								>
								<span v-else aria-label="Без окончания" role="img">—</span>
							</span>
						</UiRowMenu>
						<div v-if="!items.length" class="empty" role="status">
							У вас пока нет пати
						</div>
					</template>
				</div>
			</div>
		</div>

		<ConfirmDialog
			:location="pages.parties.children.leave"
			:open="!!leaving"
			:text="leaving ? `Ты выйдешь из партии «${leaving.party.name}».` : ''"
			ok-label="Выйти"
			:busy="partiesStore.busy"
			@close="leaving = undefined"
			@confirm="onLeave"
		>
			<template v-if="leaving?.note" #details>
				<p class="leave-note">{{ leaving.note }}</p>
			</template>
		</ConfirmDialog>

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

		<PartyScheduleDialog
			v-if="editing"
			:party="editing.party"
			@close="editing = undefined"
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
	grid-template-columns: minmax(0, 1fr) 76px repeat(3, 100px);
	gap: var(--space-4);
	align-items: center;
	padding: var(--space-4) var(--space-16) var(--space-4) var(--space-5);
}

.row--head {
	position: relative;
	font: var(--type-label);
	letter-spacing: var(--tracking-label);
	text-transform: uppercase;
	color: var(--text-muted);
	background: var(--surface-sunken);
}

.actions-heading {
	position: absolute;
	right: 16px;
	width: 32px;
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

.date {
	font: var(--type-mono);
	white-space: nowrap;
	color: var(--text-muted);
}

.leave-note {
	margin: var(--space-3) 0 0;
	padding: var(--space-2) var(--space-3);
	border-inline-start: 3px solid var(--accent);
	border-radius: var(--radius-xs);
	background: var(--accent-soft);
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
