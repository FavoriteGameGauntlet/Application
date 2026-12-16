<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { Login } from '../../../api-facade/contracts'
import FilterPanel from '../../../components/FilterPanel.vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiPicker from '../../../components/ui/UiPicker.vue'
import UiRowMenu, {
	type RowMenuItems,
} from '../../../components/ui/UiRowMenu.vue'
import UiScrollTable from '../../../components/ui/UiScrollTable.vue'
import UiSortableColumnHeader from '../../../components/ui/UiSortableColumnHeader.vue'
import UiTableHeader from '../../../components/ui/UiTableHeader.vue'
import UiUserAvatar from '../../../components/ui/UiUserAvatar.vue'
import {
	compareTableBounds,
	compareTableText,
	useTableSort,
} from '../../../composables/useTableSort'
import { resourceInterface } from '../../../interface/application'
import { RouteName } from '../../../router/routeNames'
import { useJournalStore } from '../../../stores/journalStore'
import { useMembersStore } from '../../../stores/membersStore'
import { useResourcesStore } from '../../../stores/resourcesStore'
import { useSessionStore } from '../../../stores/sessionStore'
import { useToastStore } from '../../../stores/toastStore'
import { formatPointBound, formatPointValue } from '../../../utils/format'

const route = useRoute()
const router = useRouter()
const resourcesStore = useResourcesStore()
const sessionStore = useSessionStore()
const journalStore = useJournalStore()
const membersStore = useMembersStore()
const toast = useToastStore()
const location = resourceInterface.points.children
const table = useTemplateRef<InstanceType<typeof UiScrollTable>>('table')

const query = ref(typeof route.query.q === 'string' ? route.query.q : '')
const requestedType = ref(route.query.pointType)
const selected = computed(
	() =>
		resourcesStore.personalTypes.find(
			(type) => String(type.id) === requestedType.value,
		) ?? resourcesStore.personalTypes[0],
)
const pointType = computed({
	get: () => (selected.value ? String(selected.value.id) : ''),
	set: (value: string) => {
		requestedType.value = value
	},
})
const types = computed(() =>
	resourcesStore.personalTypes.map((type) => ({
		value: String(type.id),
		label: type.name,
	})),
)

const loading = ref(false)
const failed = ref(false)
let latestRead: symbol | undefined

async function loadStandings() {
	const request = Symbol()
	latestRead = request
	loading.value = true
	failed.value = false
	try {
		await resourcesStore.loadStandings()
	} catch (error) {
		if (request === latestRead) {
			failed.value = true
			toast.error(error)
		}
	} finally {
		if (request === latestRead) loading.value = false
	}
}

onBeforeUnmount(() => {
	latestRead = undefined
})

watch(() => journalStore.revision, loadStandings, { immediate: true })

const ranking = computed(() => {
	const type = selected.value
	if (!type || failed.value) return []

	const sorted = resourcesStore.standings
		.filter(({ points }) => points[type.id] !== undefined)
		.map(({ user, points }) => ({
			user,
			name: membersStore.nameOf(user.login),
			value: points[type.id],
			minimum: type.minimum,
			maximum: type.maximum,
			isMe: user.login === sessionStore.login,
		}))
		.sort((a, b) => b.value - a.value)

	let place = 0
	return sorted.map((row, index) => {
		if (row.value !== sorted[index - 1]?.value) place = index + 1
		return { ...row, place }
	})
})

const mine = computed(() => ranking.value.find((row) => row.isMe))
const minimum = computed(() => formatPointBound(selected.value?.minimum))
const maximum = computed(() => formatPointBound(selected.value?.maximum))

type PointRow = {
	place: number
	name: string
	value: number
	minimum: number | null
	maximum: number | null
	share: number
	diff: number
}

const placeColumn = {
	key: 'place',
	label: '№',
	direction: 'ascending',
	right: false,
	compare: (a: PointRow, b: PointRow, direction: number) =>
		direction * (a.place - b.place),
} as const
const columns = [
	placeColumn,
	{
		key: 'name',
		label: 'Игрок',
		direction: 'ascending',
		right: false,
		compare: (a: PointRow, b: PointRow, direction: number) =>
			direction * compareTableText(a.name, b.name),
	},
	{
		key: 'share',
		label: 'Доля от лидера',
		direction: 'descending',
		right: false,
		compare: (a: PointRow, b: PointRow, direction: number) =>
			direction * (a.share - b.share),
	},
	{
		key: 'minimum',
		label: 'Минимум',
		direction: 'ascending',
		right: true,
		compare: (a: PointRow, b: PointRow, direction: number) =>
			compareTableBounds(a.minimum, b.minimum, direction),
	},
	{
		key: 'maximum',
		label: 'Максимум',
		direction: 'ascending',
		right: true,
		compare: (a: PointRow, b: PointRow, direction: number) =>
			compareTableBounds(a.maximum, b.maximum, direction),
	},
	{
		key: 'value',
		label: 'Значение',
		direction: 'descending',
		right: true,
		compare: (a: PointRow, b: PointRow, direction: number) =>
			direction * (a.value - b.value),
	},
	{
		key: 'diff',
		label: 'Разница',
		direction: 'descending',
		right: true,
		compare: (a: PointRow, b: PointRow, direction: number) =>
			direction * (a.diff - b.diff),
	},
] as const
type Column = (typeof columns)[number]
const initialColumn = columns.find(({ key }) => key === route.query.sort)
const { sortColumn, sortDirection, sortBy } = useTableSort<Column>(
	initialColumn ?? placeColumn,
	initialColumn ? route.query.direction : undefined,
)

watch([query, pointType, sortColumn, sortDirection], () =>
	table.value?.scrollToTop(),
)

const rows = computed(() => {
	const search = query.value.trim().toLowerCase()
	const max = ranking.value[0]?.value ?? 0
	const myValue = mine.value?.value ?? 0
	const column = sortColumn.value
	const direction = sortDirection.value === 'ascending' ? 1 : -1

	return ranking.value
		.filter(
			({ user, name }) =>
				name.toLowerCase().includes(search) ||
				user.login.toLowerCase().includes(search),
		)
		.map((row) => ({
			...row,
			share: max > 0 ? (Math.max(row.value, 0) / max) * 100 : 0,
			diff: row.value - myValue,
		}))
		.sort((a, b) => column.compare(a, b, direction))
})

const emptyText = computed(() => {
	if (!selected.value) return 'В пати пока нет типов очков'
	if (loading.value) return 'Загрузка рейтинга…'
	return ranking.value.length ? 'Игроки не найдены' : 'В пати пока нет игроков'
})

function profileLink(login: Login) {
	return {
		name: RouteName.UserDetail,
		params: { login },
		query: {
			from: RouteName.Resources,
			pointType: pointType.value,
			q: query.value || undefined,
			sort: sortColumn.value.key,
			direction: sortDirection.value,
		},
	}
}

const menuOf = (login: Login): RowMenuItems => [
	{
		label: 'Открыть профиль',
		icon: 'user',
		select: () => router.push(profileLink(login)),
	},
]

const formatDiff = (value: number) =>
	value > 0
		? `+${formatPointValue(value)}`
		: value < 0
			? formatPointValue(value)
			: '—'
</script>

<template>
	<div class="points">
		<FilterPanel
			v-model:query="query"
			class="filters"
			:aria-label="location.filters.label"
			search-label="Поиск по имени или логину игрока"
			:search-disabled="!selected"
		>
			<UiPicker
				v-model="pointType"
				label="Тип очков"
				:options="types"
				:disabled="!selected"
				:title="selected?.name"
				placeholder="Нет типов очков"
			/>
		</FilterPanel>

		<UiScrollTable
			ref="table"
			:label="
				selected ? `Рейтинг по типу «${selected.name}»` : location.ranking.label
			"
			:aria-busy="loading"
		>
			<template #header>
				<UiTableHeader
					:title="location.ranking.label"
					:count="rows.length"
					count-label="Количество игроков"
					live-count
				/>
			</template>

			<div class="row row--head" role="row">
				<UiSortableColumnHeader
					v-for="column in columns"
					:key="column.key"
					:label="column.label"
					:direction="column === sortColumn ? sortDirection : undefined"
					:right="column.right"
					@sort="sortBy(column)"
				/>
				<span
					class="actions-heading"
					role="columnheader"
					aria-label="Действия"
				></span>
			</div>

			<UiRowMenu
				v-for="row in rows"
				:key="row.user.login"
				class="row row--body"
				:class="{ 'row--me': row.isMe }"
				:label="`Действия с игроком «${row.name}»`"
				:items="menuOf(row.user.login)"
				role="row"
				show-trigger
			>
				<span class="num num--muted" role="cell">{{ row.place }}</span>
				<span class="player" role="cell">
					<RouterLink
						class="user"
						:to="profileLink(row.user.login)"
						:title="row.name"
					>
						<UiUserAvatar
							:name="row.name"
							:color="row.user.color"
							:src="membersStore.avatarOf(row.user.login)"
							:size="28"
						/>
						<span class="user__name">{{ row.name }}</span>
					</RouterLink>
				</span>
				<span role="cell">
					<span
						class="meter"
						role="img"
						:aria-label="`${Math.round(row.share)}%`"
					>
						<i class="meter__fill" :style="{ width: `${row.share}%` }"></i>
					</span>
				</span>
				<span class="num num--muted right" role="cell">{{ minimum }}</span>
				<span class="num num--muted right" role="cell">{{ maximum }}</span>
				<span class="num right" role="cell">{{
					formatPointValue(row.value)
				}}</span>
				<span
					class="num right"
					:class="{
						'num--gain': row.diff > 0,
						'num--loss': row.diff < 0,
						'num--muted': row.diff === 0,
					}"
					role="cell"
					>{{ formatDiff(row.diff) }}</span
				>
			</UiRowMenu>

			<div v-if="selected && failed" class="empty" role="status">
				Не удалось загрузить рейтинг
				<UiButton variant="outline" size="sm" @click="loadStandings"
					>Повторить загрузку</UiButton
				>
			</div>
			<div v-else-if="!rows.length" class="empty" role="status">
				{{ emptyText }}
			</div>
		</UiScrollTable>
	</div>
</template>

<style scoped>
.points {
	container-type: inline-size;
	display: flex;
	flex: 1;
	flex-direction: column;
	gap: var(--space-4);
	min-height: 0;
}

.filters {
	flex-shrink: 0;
}

.row {
	display: grid;
	grid-template-columns:
		44px minmax(0, 1fr) var(--table-progress-column-width)
		repeat(4, var(--table-compact-column-width));
	gap: var(--space-3);
	align-items: center;
	box-sizing: border-box;
	padding: var(--space-2) 68px var(--space-2) var(--space-5);
}

@container (max-width: 812px) {
	.row {
		min-width: 664px;
		grid-template-columns: 28px minmax(0, 1fr) 82px repeat(4, 84px);
		padding-inline: var(--space-3) 60px;
	}
}

.row--head > * {
	white-space: normal;
}

.actions-heading {
	position: absolute;
	width: 1px;
	height: 1px;
	overflow: hidden;
	clip-path: inset(50%);
}

.row--body {
	min-height: 56px;
	border-top: 1px solid var(--border-subtle);
}

.row--body:not(.row--me):hover {
	background: var(--surface-sunken);
}

.row--me {
	background: var(--accent-soft);
}

.row--me::before {
	content: '';
	position: absolute;
	top: 14px;
	bottom: 14px;
	left: 0;
	width: 3px;
	border-radius: var(--radius-xs);
	background: var(--accent);
}

.right {
	text-align: right;
}

.player {
	min-width: 0;
}

.user {
	display: inline-flex;
	align-items: center;
	gap: var(--space-2);
	max-width: 100%;
	color: inherit;
	text-decoration: none;
}

.user:hover {
	text-decoration: underline;
}

.user__name {
	overflow: hidden;
	font: var(--type-body-sm);
	font-weight: var(--fw-semibold);
	color: var(--text-strong);
	text-overflow: ellipsis;
	white-space: nowrap;
}

.num {
	font: var(--fw-medium) var(--fs-14) / 1.2 var(--font-mono);
	font-variant-numeric: tabular-nums;
	color: var(--text-strong);
	overflow-wrap: anywhere;
}

.num--muted {
	color: var(--text-muted);
}

.num--gain {
	color: var(--success-text);
}

.num--loss {
	color: var(--danger-text);
}

.meter {
	display: block;
	width: calc(100% - var(--participant-value-inset));
	height: 6px;
	overflow: hidden;
	background: var(--border-subtle);
	border-radius: var(--radius-xs);
}

.meter__fill {
	display: block;
	height: 100%;
	background: var(--accent);
	border-radius: inherit;
}

.empty {
	display: flex;
	align-items: center;
	gap: var(--space-3);
	padding: var(--space-5);
	color: var(--text-muted);
	border-top: 1px solid var(--border-subtle);
}
</style>
