<script setup lang="ts">
import UiScrollTable from '../../../components/ui/UiScrollTable.vue'
import { nameMaxLength } from '../../../constants/nameLimits'
import { computed, ref, watch } from 'vue'
import type {
	RemovedWishlistEntry,
	WishlistEntry,
} from '../../../api-facade/contracts'
import UiPicker from '../../../components/ui/UiPicker.vue'
import UiBadge from '../../../components/ui/UiBadge.vue'
import FilterPanel from '../../../components/FilterPanel.vue'
import UiIconButton from '../../../components/ui/UiIconButton.vue'
import UiInput from '../../../components/ui/UiInput.vue'
import UiRowMenu, {
	type RowMenuItems,
} from '../../../components/ui/UiRowMenu.vue'
import GameTableSection from './GameTableSection.vue'
import UiUserAvatar from '../../../components/ui/UiUserAvatar.vue'
import { useMembersStore } from '../../../stores/membersStore'
import { useSessionStore } from '../../../stores/sessionStore'
import { useToastStore } from '../../../stores/toastStore'
import { useWishlistStore } from '../../../stores/wishlistStore'
import { dayOf, formatShortDay } from '../../../utils/calendar'
import { interfacePages as pages } from '../../../interface/application'

type Props = {
	/** whose wishlist is shown */
	user: string
	/** the current user owns this list */
	mine?: boolean
}

const { user } = defineProps<Props>()

const membersStore = useMembersStore()
const sessionStore = useSessionStore()
const toastStore = useToastStore()
const wishlistStore = useWishlistStore()

const sections = [
	{
		value: 'waiting',
		label: 'Ожидают выбора',
		empty: 'Нет игр, ожидающих выбора.',
	},
	{ value: 'started', label: 'Начатые', empty: 'Начатых игр нет.' },
	{ value: 'removed', label: 'Удалённые', empty: 'Удалённых игр нет.' },
] as const
const stateOptions = [{ value: 'all', label: 'Все' }, ...sections]
const state = ref('all')
const query = ref('')

const actions = computed(() => wishlistStore.actionsFor(user))
const editingId = ref<number>()
watch(
	() => actions.value.rename,
	(allowed) => {
		if (!allowed) editingId.value = undefined
	},
)
const editingName = ref('')

watch(
	() => user,
	() => {
		editingId.value = undefined
		query.value = ''
		Promise.all([
			wishlistStore.load(user),
			wishlistStore.loadRemoved(user),
		]).catch((e) => toastStore.error(e))
	},
	{ immediate: true },
)

const games = computed(() => wishlistStore.lists[user] ?? [])

const startEdit = (game: WishlistEntry) => {
	editingId.value = game.id
	editingName.value = game.name
}

/** an empty name is not saved: the field turns red and the button says why */
const isNameEmpty = computed(() => !editingName.value.trim())

const saving = ref(false)
const saveEdit = async () => {
	const id = editingId.value

	if (
		saving.value ||
		!actions.value.rename ||
		id === undefined ||
		isNameEmpty.value
	)
		return

	const owner = user
	saving.value = true
	try {
		if (
			(await wishlistStore.rename(owner, id, editingName.value.trim())) &&
			user === owner &&
			editingId.value === id
		)
			editingId.value = undefined
	} finally {
		saving.value = false
	}
}

const onEditKeydown = (event: KeyboardEvent) => {
	if (event.key === 'Enter') saveEdit()
	if (event.key === 'Escape') editingId.value = undefined
}

const menuOf = (
	game: WishlistEntry,
	removalKind?: RemovedWishlistEntry['removalKind'],
): RowMenuItems => {
	const removed = removalKind ? { ...game, removalKind } : undefined
	const absentReason = removed ? 'Игры нет в списке желаемого' : undefined
	return [
		{
			label: 'Переименовать',
			icon: 'pencil',
			disabledReason:
				absentReason ??
				(actions.value.rename
					? undefined
					: (sessionStore.readOnlyReason ??
						(user === sessionStore.login
							? 'Переименование игр запрещено в этой партии'
							: 'Переименовать игру в чужом списке может только администратор'))),
			select: () => startEdit(game),
		},
		{
			label: 'Вернуть',
			icon: 'rotate-ccw',
			disabledReason: removed
				? wishlistStore.restoreReason(user, removed)
				: 'Игра уже в списке',
			select: () => {
				if (removed) void wishlistStore.restore(user, removed)
			},
		},
		{
			label: 'Удалить',
			icon: 'trash-2',
			danger: true,
			disabledReason:
				absentReason ??
				(actions.value.remove
					? undefined
					: (sessionStore.readOnlyReason ??
						'Удаление игр запрещено в этой партии')),
			select: () => wishlistStore.remove(user, game),
		},
	]
}

const groups = computed(() => {
	const search = query.value.trim().toLowerCase()
	const removed = wishlistStore.removed[user] ?? []
	return sections
		.filter((section) => state.value === 'all' || section.value === state.value)
		.map(({ value, label, empty }) => {
			const kind = value === 'waiting' ? undefined : value
			const entries = kind
				? removed.filter((game) => game.removalKind === kind)
				: games.value
			return {
				title: label,
				empty: search ? 'Ничего не нашлось.' : empty,
				rows: entries
					.filter((game) => game.name.toLowerCase().includes(search))
					.map((game) => ({
						game,
						menu: menuOf(game, kind),
					})),
				inactive: !!kind,
			}
		})
})
const count = computed(() =>
	groups.value.reduce((sum, group) => sum + group.rows.length, 0),
)
</script>

<template>
	<FilterPanel v-model:query="query" aria-label="Фильтры игр">
		<slot />
		<UiPicker
			v-model="state"
			label="Состояние"
			:options="stateOptions"
			:active="state !== 'all'"
		/>
	</FilterPanel>

	<UiScrollTable :label="`Список желаемого ${user}`">
		<template #header><slot name="header" :count /></template>
		<div class="row row--head" role="row">
			<span role="columnheader">Игра</span>
			<span role="columnheader">Добавлена</span>
			<span role="columnheader">Кто добавил</span>
		</div>

		<GameTableSection
			v-for="group in groups"
			:key="group.title"
			:title="group.title"
			:columns="3"
			:empty-text="group.rows.length ? undefined : group.empty"
		>
			<UiRowMenu
				v-for="{ game, menu } in group.rows"
				:key="game.id"
				class="row row--body"
				:class="{
					'row--editing': editingId === game.id,
					'row--dead': group.inactive,
				}"
				role="row"
				:items="menu"
				label="Действия с игрой"
				:disabled-reason="
					editingId === game.id ? 'Завершите редактирование' : undefined
				"
			>
				<span v-if="editingId === game.id" class="edit" role="cell">
					<UiInput
						v-model="editingName"
						:max-length="nameMaxLength"
						compact
						auto-focus
						:disabled="saving"
						:invalid="isNameEmpty"
						:aria-label="pages.games.children.wishlist.children.rename.label"
						@keydown="onEditKeydown"
					/>
					<UiIconButton
						icon="check"
						size="sm"
						:label="isNameEmpty ? 'Заполните название' : 'Сохранить'"
						:disabled="saving || isNameEmpty"
						@click="saveEdit"
					/>
					<UiIconButton
						icon="x"
						size="sm"
						label="Отмена"
						:disabled="saving"
						@click="editingId = undefined"
					/>
				</span>
				<span v-else class="name" role="cell">
					<span class="name__text">{{ game.name }}</span>
				</span>
				<span class="date" role="cell">{{
					formatShortDay(dayOf(game.addedDate))
				}}</span>
				<span class="author" role="cell">
					<template v-if="game.addedBy">
						<UiUserAvatar
							:name="membersStore.nameOf(game.addedBy)"
							:color="membersStore.colorOf(game.addedBy)"
							:src="membersStore.avatarOf(game.addedBy)"
							:size="24"
						/>
						<span class="author__name">{{
							membersStore.nameOf(game.addedBy)
						}}</span>
						<UiBadge v-if="game.addedBy === sessionStore.login" tone="accent"
							>ты</UiBadge
						>
					</template>
					<span v-else class="none">—</span>
				</span>
			</UiRowMenu>
		</GameTableSection>
	</UiScrollTable>
</template>

<style scoped>
.row {
	display: grid;
	grid-template-columns: minmax(0, 1fr) minmax(88px, 130px) minmax(100px, 200px);
	gap: 16px;
	align-items: center;
	box-sizing: border-box;
	padding: 12px 60px 12px 20px;
}

.row--body {
	min-height: 56px;
	border-top: 1px solid var(--border-subtle);
}

.row--body:hover,
.row--editing {
	background: var(--surface-sunken);
}

.row--dead .name__text,
.row--dead .date,
.row--dead .author {
	opacity: 0.5;
}

.name {
	display: flex;
	align-items: center;
	gap: 8px;
	min-width: 0;
}

.name__text {
	overflow: hidden;
	font: 600 15px / 1.35 var(--font-body);
	color: var(--text-strong);
	text-overflow: ellipsis;
	white-space: nowrap;
}

.edit {
	display: flex;
	align-items: center;
	gap: 4px;
	min-width: 0;
}

.edit > :first-child {
	flex: 1;
	min-width: 0;
}

.date {
	color: var(--text-body);
}

.author {
	display: flex;
	align-items: center;
	gap: 8px;
	min-width: 0;
}

.author__name {
	overflow: hidden;
	color: var(--text-body);
	text-overflow: ellipsis;
	white-space: nowrap;
}

.none {
	color: var(--text-muted);
}
</style>
