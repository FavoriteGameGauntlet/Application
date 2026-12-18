<script setup lang="ts">
import { computed, watch, useTemplateRef } from 'vue'
import { type LocationQuery, useRouter } from 'vue-router'
import UiInput from '../../../components/ui/UiInput.vue'
import UiRowMenu from '../../../components/ui/UiRowMenu.vue'
import UiScrollArea from '../../../components/ui/UiScrollArea.vue'
import UiSortableHeader from '../../../components/ui/UiSortableHeader.vue'
import UiTableHeader from '../../../components/ui/UiTableHeader.vue'
import UiUserAvatar from '../../../components/ui/UiUserAvatar.vue'

import type { PointType, Login } from '../../../api-facade/contracts'
import { usePageState } from '../../../composables/usePageState'
import {
	useTableSort,
	compareTableText,
} from '../../../composables/useTableSort'
import { useResourcesStore } from '../../../stores/resourcesStore'
import { useMembersStore } from '../../../stores/membersStore'
import { useSessionStore } from '../../../stores/sessionStore'
import { RouteName } from '../../../router/routeNames'
import { formatPointBound as format } from '../../../utils/format'
import { signedAmount } from '../../../utils/formatResource'
import { plural } from '../../../utils/plural'
import CatalogIdentity from '../../../components/CatalogIdentity.vue'
import { resourceInterface } from '../../../interface/application'

const { point, user, balance, initial } = defineProps<{
	point: PointType
	user: Login
	balance: number | null
	initial?: LocationQuery
}>()
const unit = computed(() => {
	const { one, several, many } = point.unitForms
	return balance == null ? '' : plural(balance, [one, several, many])
})
const router = useRouter()
const members = useMembersStore()
const store = useResourcesStore()
const session = useSessionStore()
const scroll = useTemplateRef<InstanceType<typeof UiScrollArea>>('scroll')
const query = usePageState('rankingQuery', '')
if (typeof initial?.q === 'string') query.value = initial.q
const columns = [
	{ key: 'place', label: '№', direction: 'ascending' },
	{ key: 'name', label: 'Игрок', direction: 'ascending' },
	{ key: 'share', label: 'Доля от лидера', direction: 'descending' },
	{ key: 'value', label: 'Значение', right: true, direction: 'descending' },
	{ key: 'diff', label: 'Разница', right: true, direction: 'descending' },
] as const
type Column = (typeof columns)[number]
const initialColumn = columns.find((c) => c.key === initial?.sort)
const {
	sortColumn: selected,
	sortDirection: direction,
	sortBy: sort,
} = useTableSort<Column>(
	columns,
	initialColumn ?? columns[0],
	initialColumn ? initial?.direction : undefined,
)
function profileLink(login: Login) {
	return {
		name: RouteName.UserDetail,
		params: { login },
		query: {
			from: RouteName.Resources,
			user: user === session.login ? undefined : user,
			pointType: String(point.id),
			q: query.value || undefined,
			sort: selected.value.key,
			direction: direction.value,
		},
	}
}
const ranking = computed(() => {
	if (point.isShared) return []
	const all = store.standings
		.filter(({ points }) => points[point.id] !== undefined)
		.map(({ user, points }) => ({
			login: user.login,
			color: user.color,
			name: members.nameOf(user.login),
			value: points[point.id],
		}))
		.sort((a, b) => b.value - a.value)
	const max = all[0]?.value ?? 0
	const mine = all.find((r) => r.login === session.login)?.value
	let place = 0
	return all.map((row, index) => {
		if (row.value !== all[index - 1]?.value) place = index + 1
		return {
			...row,
			place,
			diff: mine == null ? null : row.value - mine,
			share: max > 0 ? (Math.max(row.value, 0) / max) * 100 : 0,
		}
	})
})
const rows = computed(() => {
	const q = query.value.trim().toLowerCase()
	const key = selected.value.key
	const order = direction.value === 'ascending' ? 1 : -1
	return ranking.value
		.filter(
			(row) =>
				row.name.toLowerCase().includes(q) ||
				row.login.toLowerCase().includes(q),
		)
		.sort(
			(a, b) =>
				order *
				(key === 'name'
					? compareTableText(a.name, b.name)
					: (a[key] ?? 0) - (b[key] ?? 0)),
		)
})
watch([() => point.id, () => user], () => scroll.value?.el?.scrollTo(0, 0))
const table = useTemplateRef('table')
watch([query, selected, direction], () => {
	const el = scroll.value?.el
	if (el && table.value) {
		const over =
			el.getBoundingClientRect().top - table.value.getBoundingClientRect().top
		if (over > 0) el.scrollTop -= over
	}
})
</script>
<template>
	<UiScrollArea
		ref="scroll"
		remember="pointDetails"
		class="details"
		tabindex="0"
	>
		<div class="summary">
			<CatalogIdentity
				:entry="{ ...point, deleted: false }"
				:view="point.isShared ? 'shared' : 'points'"
			/>
			<p v-if="point.description">{{ point.description }}</p>
			<dl>
				<div>
					<dt>Значение</dt>
					<dd>
						{{ format(balance)
						}}<template v-if="unit">{{ '\u00a0' + unit }}</template>
					</dd>
				</div>
				<div>
					<dt>Минимум</dt>
					<dd>{{ format(point.minimum) }}</dd>
				</div>
				<div>
					<dt>Максимум</dt>
					<dd>{{ format(point.maximum) }}</dd>
				</div>
			</dl>
		</div>
		<template v-if="!point.isShared">
			<UiTableHeader
				:title="resourceInterface.points.children.ranking.title"
				:count="rows.length"
				:total="ranking.length"
				count-label="Количество игроков"
				live-count
			>
				<template #actions>
					<UiInput
						v-model="query"
						icon="search"
						placeholder="Поиск игрока"
						aria-label="Поиск по имени или логину игрока"
						list-search
						clear-search
					/>
				</template>
			</UiTableHeader>
			<div
				ref="table"
				role="table"
				:aria-label="'Рейтинг по типу «' + point.name + '»'"
			>
				<UiSortableHeader :columns :selected :direction @sort="sort" />
				<UiRowMenu
					v-for="row in rows"
					:key="row.login"
					role="row"
					class="row player"
					:class="{ active: row.login === user }"
					:label="'Действия с игроком «' + row.name + '»'"
					show-trigger
					:items="[
						{
							label: 'Открыть профиль',
							icon: 'user',
							select: () => router.push(profileLink(row.login)),
						},
					]"
				>
					<span role="cell" class="muted">{{ row.place }}</span>
					<div role="cell" class="who">
						<RouterLink
							:to="profileLink(row.login)"
							class="profile"
							:title="'Открыть профиль игрока «' + row.name + '»'"
						>
							<UiUserAvatar
								aria-hidden="true"
								:name="row.name"
								:color="row.color"
								:src="members.avatarOf(row.login)"
								:size="28"
							/>
							<span>{{ row.name }}</span>
						</RouterLink>
					</div>
					<div role="cell">
						<div
							class="meter"
							role="img"
							:aria-label="Math.round(row.share) + '%'"
							:title="Math.round(row.share) + '%'"
						>
							<i :style="{ width: row.share + '%' }"></i>
						</div>
					</div>
					<span role="cell" class="right">{{ format(row.value) }}</span>
					<span
						role="cell"
						class="right"
						:class="{ muted: !row.diff }"
						title="Разница с моим балансом"
						>{{ row.diff ? signedAmount(row.diff) : '—' }}</span
					>
				</UiRowMenu>
			</div>
			<div v-if="!rows.length" class="empty" role="status">
				{{ ranking.length ? 'Игроки не найдены' : 'В пати пока нет игроков' }}
			</div>
		</template>
	</UiScrollArea>
</template>
<style scoped>
.details {
	--inset: var(--space-5);
	flex: 1;
	font: var(--type-body-sm);
	user-select: text;
	overflow-wrap: anywhere;
}
.summary {
	padding: var(--inset);
}
.summary:has(+ .table-header) {
	padding-bottom: 0;
}
.row--head {
	font: var(--type-label);
	letter-spacing: var(--tracking-label);
	text-transform: uppercase;
	color: var(--text-muted);
}
p {
	margin: var(--space-3) 0 0;
	text-wrap: pretty;
	white-space: pre-line;
}
dl {
	display: grid;
	grid-template-columns: 1.45fr 1fr 1fr;
	margin: var(--space-4) 0 0;
	padding: var(--space-3) 0;
	background: var(--surface-sunken);
	border-radius: var(--radius-md);
}
dl > div {
	display: grid;
	gap: var(--space-1);
	align-content: start;
	padding: 0 var(--space-4);
}
dl > div + div {
	border-left: 1px solid var(--border-default);
}
dt {
	font: var(--type-caption);
	color: var(--text-muted);
}
dd {
	margin: 0;
	font: var(--form-control-font);
	font-weight: var(--fw-bold);
	font-variant-numeric: tabular-nums;
	color: var(--text-strong);
}
.table-header {
	padding-inline: var(--inset);
}
.table-header :deep(.table-header__actions) {
	width: min(216px, 48%);
}
.table-header :deep(.ui-field) {
	width: 100%;
	min-width: 0;
}
.row {
	display: grid;
	grid-template-columns: 28px minmax(0, 1fr) clamp(86px, 16%, 154px) repeat(
			2,
			clamp(85px, 14%, 116px)
		);
	align-items: center;
	gap: var(--space-3);
	padding: 0 60px 0 var(--inset);
}
.row--head {
	position: sticky;
	top: 0;
	z-index: 1;
	min-height: var(--space-10);
	background: var(--surface-sunken);
}
.row--head :deep(.column-header__button) {
	text-align: left;
}
.player {
	min-height: 52px;
	padding-block: var(--space-2);
	border-top: 1px solid var(--border-subtle);
	font: var(--type-mono);
	font-size: var(--fs-14);
	color: var(--text-strong);
}
.active::before {
	content: '';
	position: absolute;
	inset: 12px auto 12px 0;
	width: 3px;
	background: var(--accent);
	border-radius: var(--radius-xs);
}
.who {
	min-width: 0;
}
.profile {
	text-decoration: none;
	display: flex;
	align-items: center;
	gap: var(--space-2);
	max-width: 100%;
	background: none;
	border: 0;
	cursor: pointer;
	padding: 0;
	color: inherit;
	font: var(--type-body-sm);
	font-weight: var(--fw-semibold);
}
.profile:hover {
	color: var(--amber-700);
}
[data-theme='dark'] .profile:hover {
	color: var(--accent);
}
.profile span:last-child {
	white-space: nowrap;
	overflow: hidden;
	text-overflow: ellipsis;
}
.muted,
.empty {
	color: var(--text-muted);
}
.empty {
	padding: var(--space-5);
	text-align: center;
}
.right {
	text-align: right;
}
.meter {
	height: 6px;
	border-radius: var(--radius-xs);
	background: var(--border-subtle);
	overflow: hidden;
}
.meter i {
	display: block;
	height: 100%;
	background: var(--accent);
	border-radius: inherit;
}
@container (max-width:565px) {
	.details {
		--inset: var(--space-3);
	}
	.row {
		grid-template-columns: 24px minmax(0, 1fr) 68px 78px 68px;
		gap: 8px;
		padding-right: 48px;
	}
	.row--head {
		letter-spacing: 0.03em;
	}
	.row--head :deep(.column-header__button) {
		gap: 0;
	}
	.player :deep(.ui-row-menu__action) {
		right: 6px;
	}
	dl > div {
		padding: 0 var(--space-3);
	}
}
@container (max-width:435px) {
	.row {
		min-width: 408px;
	}
	.profile :deep(.ui-user-avatar) {
		display: none;
	}
}
@media (max-height: 800px) {
	.summary {
		padding-top: 14px;
	}
	p {
		margin-top: 8px;
	}
	dl {
		margin-top: 12px;
		padding-block: 10px;
	}
	.player {
		min-height: 48px;
	}
}
</style>
