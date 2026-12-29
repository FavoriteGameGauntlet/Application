<script setup lang="ts">
import { useResourceCard } from '../../composables/useResourceCard'
import { compareText } from '../../utils/alphabetical'
import { usePageState } from '../../composables/usePageState'
import { computed, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { Member, UserStatus } from '../../api-facade/contracts'
import FilterPanel from '../../components/FilterPanel.vue'
import MemberIdentity from '../../components/MemberIdentity.vue'
import UiBadge from '../../components/ui/UiBadge.vue'
import UiButton from '../../components/ui/UiButton.vue'
import UiPageHeader from '../../components/ui/UiPageHeader.vue'
import UiPicker from '../../components/ui/UiPicker.vue'
import UiRowMenu, { type RowMenuItems } from '../../components/ui/UiRowMenu.vue'
import UiScrollTable from '../../components/ui/UiScrollTable.vue'
import UiSortableHeader from '../../components/ui/UiSortableHeader.vue'
import UiTableHeader from '../../components/ui/UiTableHeader.vue'
import { useTableSort } from '../../composables/useTableSort'
import { interfacePages } from '../../interface/application'
import { RouteName } from '../../router/routeNames'
import { useMembersStore } from '../../stores/membersStore'
import { useSessionStore } from '../../stores/sessionStore'
import { useToastStore } from '../../stores/toastStore'
import { formatDuration } from '../../utils/format'
import { userStatusView } from '../../utils/userStatus'
import usersHeaderUrl from './users-header.svg?no-inline'

const { previewPlayer } = useResourceCard()
const location = interfacePages.users
const route = useRoute()
const router = useRouter()
const membersStore = useMembersStore()
const sessionStore = useSessionStore()
const toast = useToastStore()
const users = useTemplateRef<HTMLElement>('users')
const table = useTemplateRef<InstanceType<typeof UiScrollTable>>('table')

const statusLabels: Record<UserStatus | 'all', string> = {
	all: 'Все',
	playing: 'Играют',
	paused: 'Онлайн',
	offline: 'Оффлайн',
}
const statusOptions = Object.entries(statusLabels).map(([value, label]) => ({
	pinned: value === 'all',
	value,
	label,
}))
const query = usePageState('query', '')
if (typeof route.query.q === 'string') query.value = route.query.q
const status = usePageState('status', 'all')
if (typeof route.query.status === 'string')
	status.value =
		statusOptions.find((o) => o.value === route.query.status)?.value ?? 'all'

const statusOrder: Record<UserStatus, number> = {
	playing: 0,
	paused: 1,
	offline: 2,
}
const nameColumn = {
	key: 'name',
	label: 'Игрок',
	direction: 'ascending',
	right: false,
	compare: (a: Member, b: Member) =>
		compareText(a.displayName ?? a.user.login, b.displayName ?? b.user.login),
} as const
const columns = [
	nameColumn,
	{
		key: 'status',
		label: 'Статус',
		direction: 'ascending',
		right: false,
		compare: (a: Member, b: Member) =>
			statusOrder[a.status] - statusOrder[b.status],
	},
	{
		key: 'currentGame',
		label: 'Текущая игра',
		direction: 'ascending',
		right: false,
		compare: (a: Member, b: Member) =>
			compareText(a.currentGame ?? '', b.currentGame ?? ''),
	},
	{
		key: 'playedSeconds',
		label: 'Сыграно',
		direction: 'descending',
		right: true,
		compare: (a: Member, b: Member) => a.playedSeconds - b.playedSeconds,
	},
	{
		key: 'completedCount',
		label: 'Пройдено',
		direction: 'descending',
		right: true,
		compare: (a: Member, b: Member) => a.completedCount - b.completedCount,
	},
	{
		key: 'spinsCount',
		label: 'Прокруты',
		direction: 'descending',
		right: true,
		compare: (a: Member, b: Member) => a.spinsCount - b.spinsCount,
	},
] as const
type Column = (typeof columns)[number]

const initialColumn = columns.find(({ key }) => key === route.query.sort)
const { sortColumn, sortDirection, sortBy } = useTableSort<Column>(
	columns,
	initialColumn ?? nameColumn,
	initialColumn ? route.query.direction : undefined,
)

const members = computed(() => membersStore.list)
const maxPlayed = computed(() =>
	members.value.reduce((max, member) => Math.max(max, member.playedSeconds), 0),
)
const rows = computed(() => {
	const q = query.value.trim().toLowerCase()
	const column = sortColumn.value
	const direction = sortDirection.value === 'ascending' ? 1 : -1
	return members.value
		.filter(
			(m) =>
				(status.value === 'all' || m.status === status.value) &&
				(!q ||
					m.user.login.toLowerCase().includes(q) ||
					m.displayName?.toLowerCase().includes(q)),
		)
		.sort((a, b) => {
			if (
				column.key === 'currentGame' &&
				Boolean(a.currentGame) !== Boolean(b.currentGame)
			) {
				return a.currentGame ? -1 : 1
			}
			return direction * column.compare(a, b)
		})
})

const share = (member: Member) =>
	maxPlayed.value ? `${(member.playedSeconds / maxPlayed.value) * 100}%` : '0'

function profileLink(member: Member, fromMenu = false) {
	const defaultSort =
		sortColumn.value === nameColumn &&
		sortDirection.value === nameColumn.direction
	return {
		name: RouteName.UserDetail,
		params: { login: member.user.login },
		query: {
			q: query.value || undefined,
			status: status.value === 'all' ? undefined : status.value,
			sort: defaultSort ? undefined : sortColumn.value.key,
			direction: defaultSort ? undefined : sortDirection.value,
			memberRow: fromMenu ? 'menu' : 'name',
		},
	}
}

function menuOf(member: Member): RowMenuItems {
	return [
		{
			label: 'Открыть профиль',
			icon: 'player',
			select: () => router.push(profileLink(member, true)),
		},
	]
}

const loading = ref(false)
const failed = ref(false)

async function loadMembers() {
	if (loading.value) return
	loading.value = true
	failed.value = false
	try {
		await membersStore.load()
	} catch (error) {
		failed.value = true
		toast.error(error)
	} finally {
		loading.value = false
	}
}

watch([status, query], () => table.value?.scrollToTop())

onMounted(() => {
	const login = route.query.focusMember
	if (typeof login === 'string') {
		const row = users.value?.querySelector(
			`[data-member="${CSS.escape(login)}"]`,
		)
		const target = row?.querySelector<HTMLElement>(
			route.query.memberRow === 'menu' ? 'button' : 'a',
		)
		target?.focus()
	}
	void loadMembers()
})
</script>

<template>
	<div ref="users" class="users">
		<UiPageHeader :location :motif="`${usersHeaderUrl}#users-header`" />

		<FilterPanel
			v-model:query="query"
			:aria-label="location.children.filters.label"
		>
			<UiPicker v-model="status" label="Статус" :options="statusOptions" />
		</FilterPanel>

		<UiScrollTable
			ref="table"
			class="members-panel"
			:label="location.children.list.label"
			:aria-busy="loading"
			aria-labelledby="members-title"
		>
			<template #header>
				<UiTableHeader
					:title="location.children.list.label"
					title-id="members-title"
					:count="failed ? 0 : rows.length"
					count-label="Количество участников"
					live-count
				/>
			</template>

			<UiSortableHeader
				:columns
				:selected="sortColumn"
				:direction="sortDirection"
				@sort="sortBy"
			/>

			<template v-if="!failed">
				<UiRowMenu
					v-for="member in rows"
					:key="member.user.login"
					class="row row--body"
					:class="{ 'row--me': member.user.login === sessionStore.login }"
					:items="menuOf(member)"
					:label="`Действия с участником «${member.displayName ?? member.user.login}»`"
					:data-member="member.user.login"
					role="row"
					show-trigger
					@click="router.push(profileLink(member))"
				>
					<span role="cell">
						<RouterLink
							class="profile-link"
							:to="profileLink(member)"
							v-bind="previewPlayer(member.user.login)"
							@click.stop
						>
							<MemberIdentity :member />
						</RouterLink>
					</span>
					<span class="status" role="cell">
						<UiBadge :tone="userStatusView[member.status].tone" dot>
							{{ userStatusView[member.status].label }}
						</UiBadge>
					</span>
					<span
						class="game"
						:class="{ 'game--none': !member.currentGame }"
						:title="member.currentGame ?? undefined"
						role="cell"
					>
						{{ member.currentGame ?? 'нет игры' }}
					</span>
					<span class="played right" role="cell">
						<span class="num">{{
							formatDuration(member.playedSeconds, { compact: true })
						}}</span>
						<span class="meter" aria-hidden="true">
							<i class="meter__fill" :style="{ width: share(member) }"></i>
						</span>
					</span>
					<span class="num right" role="cell">{{ member.completedCount }}</span>
					<span class="num right" role="cell">{{ member.spinsCount }}</span>
				</UiRowMenu>
			</template>

			<div v-if="failed" class="empty" role="status">
				<span>Не удалось загрузить участников</span>
				<UiButton variant="outline" size="sm" @click="loadMembers"
					>Повторить загрузку</UiButton
				>
			</div>
			<div v-else-if="!rows.length" class="empty" role="status">
				{{
					loading && !members.length
						? 'Загрузка участников…'
						: members.length
							? 'Участники не найдены'
							: 'В партии пока нет участников'
				}}
			</div>
		</UiScrollTable>
	</div>
</template>

<style scoped>
.users {
	display: flex;
	flex: 1;
	flex-direction: column;
	gap: var(--space-4);
	min-height: 0;
}

.users > :not(.members-panel) {
	flex-shrink: 0;
}

.row {
	display: grid;
	grid-template-columns:
		minmax(0, 1.5fr) 100px minmax(120px, 1.3fr) var(
			--table-progress-column-width
		)
		repeat(2, var(--table-compact-column-width));
	gap: var(--space-3);
	align-items: center;
	box-sizing: border-box;
	min-width: 812px;
	padding: var(--space-3) 68px var(--space-3) var(--space-5);
}

.row--body {
	min-height: 64px;
	border-top: 1px solid var(--border-subtle);
	cursor: pointer;
}

.row--body:is(:hover, :focus-within) {
	background: var(--surface-sunken);
}

.row--me::before {
	content: '';
	position: absolute;
	top: 16px;
	bottom: 16px;
	left: 0;
	width: 3px;
	border-radius: 2px;
	background: var(--accent);
}

.profile-link {
	display: block;
	color: inherit;
	text-decoration: none;
	border-radius: var(--radius-xs);
}

.row--head :deep(.column-header--right),
.right {
	padding-inline-end: var(--participant-value-inset);
	text-align: right;
}

.status {
	display: flex;
}

.game {
	overflow: hidden;
	font: 600 15px / 1.35 var(--font-body);
	color: var(--text-strong);
	text-overflow: ellipsis;
	white-space: nowrap;
}

.game--none {
	font-weight: 400;
	color: var(--text-muted);
}

.played {
	display: flex;
	flex-direction: column;
	gap: 6px;
	min-width: 0;
	white-space: nowrap;
}

.num {
	font: 500 14px / 1.2 var(--font-mono);
	font-variant-numeric: tabular-nums;
	color: var(--text-strong);
}

.meter {
	display: block;
	height: 6px;
	overflow: hidden;
	background: var(--border-subtle);
	border-radius: 3px;
}

.meter__fill {
	display: block;
	height: 100%;
	background: var(--accent);
	border-radius: 3px;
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
