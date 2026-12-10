<script setup lang="ts">
import { nameMaxLength } from '../../../constants/nameLimits'
import { computed, ref, watch } from 'vue'
import type {
	RemovedWishlistEntry,
	WishlistEntry,
} from '../../../api-facade/contracts'
import UiBadge from '../../../components/ui/UiBadge.vue'
import ListBar from '../../../components/ListBar.vue'
import UiIconButton from '../../../components/ui/UiIconButton.vue'
import UiInput from '../../../components/ui/UiInput.vue'
import UiRowMenu, {
	type RowMenuItem,
} from '../../../components/ui/UiRowMenu.vue'
import UiSwitch from '../../../components/ui/UiSwitch.vue'
import UiUserAvatar from '../../../components/ui/UiUserAvatar.vue'
import { useMembersStore } from '../../../stores/membersStore'
import { useSessionStore } from '../../../stores/sessionStore'
import { useParametersStore } from '../../../stores/parametersStore'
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

const { user, mine } = defineProps<Props>()

const membersStore = useMembersStore()
const sessionStore = useSessionStore()
const toastStore = useToastStore()
const wishlistStore = useWishlistStore()
const parametersStore = useParametersStore()

const query = ref('')
const showRemoved = ref(false)

const loadingAccess = ref(true)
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
	async (owner, _, onCleanup) => {
		let active = true
		onCleanup(() => {
			active = false
		})
		loadingAccess.value = true
		editingId.value = undefined
		showRemoved.value = false
		query.value = ''
		try {
			await Promise.all([wishlistStore.load(owner), parametersStore.load()])
		} catch (e) {
			if (active) toastStore.error(e)
		} finally {
			if (active) loadingAccess.value = false
		}
	},
	{ immediate: true },
)

watch(showRemoved, async (shown) => {
	if (!shown) return

	try {
		await wishlistStore.loadRemoved(user)
	} catch (e) {
		toastStore.error(e)
	}
})

const games = computed(() => wishlistStore.lists[user] ?? [])

const pendingAction = ref(false)
const startEdit = async (game: WishlistEntry) => {
	if (loadingAccess.value || pendingAction.value) return
	const owner = user
	pendingAction.value = true
	try {
		if (
			(await wishlistStore.confirmEntryAction(owner, 'rename')) === undefined ||
			owner !== user
		)
			return
		editingId.value = game.id
		editingName.value = game.name
	} catch (e) {
		toastStore.error(e)
	} finally {
		pendingAction.value = false
	}
}
const remove = async (game: WishlistEntry) => {
	if (loadingAccess.value || pendingAction.value) return
	pendingAction.value = true
	try {
		await wishlistStore.remove(user, game)
	} finally {
		pendingAction.value = false
	}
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
): RowMenuItem[] => {
	if (removalKind) {
		const entry = { ...game, removalKind }
		return wishlistStore.canRestore(user, entry)
			? [
					{
						label: 'Вернуть',
						icon: 'rotate-ccw',
						select: () => wishlistStore.restore(user, entry),
					},
				]
			: []
	}
	const checking =
		loadingAccess.value || pendingAction.value
			? 'Проверяются права'
			: !parametersStore.confirmedParty
				? 'Права не подтверждены'
				: undefined
	return [
		{
			label: 'Переименовать',
			icon: 'pencil',
			disabledReason:
				checking ??
				(actions.value.rename
					? undefined
					: (sessionStore.readOnlyReason ??
						(user === sessionStore.login
							? 'Переименование игр запрещено в этой партии'
							: 'Переименовать игру в чужом списке может только администратор'))),
			select: () => startEdit(game),
		},
		{
			label: 'Удалить',
			icon: 'trash-2',
			danger: true,
			disabledReason:
				checking ??
				(actions.value.remove
					? undefined
					: (sessionStore.readOnlyReason ??
						'Удаление игр запрещено в этой партии')),
			select: () => remove(game),
		},
	]
}

const rows = computed(() => {
	const q = query.value.trim().toLowerCase()
	const matches = (g: WishlistEntry) => !q || g.name.toLowerCase().includes(q)

	return [
		...games.value
			.filter(matches)
			.map((game) => ({ game, removalKind: undefined })),
		...(showRemoved.value
			? (wishlistStore.removed[user] ?? [])
					.filter(matches)
					.map((game) => ({ game, removalKind: game.removalKind }))
			: []),
	].map(({ game, removalKind }) => {
		const menu = menuOf(game, removalKind)
		return {
			game,
			removalKind,
			menu,
			menuLabel: menu.length ? 'Действия с игрой' : 'Нет доступных действий',
		}
	})
})

const emptyText = computed(() => {
	if (games.value.length) return 'Ничего не нашлось.'
	if (wishlistStore.addReason(user)) return 'Список желаемого пуст.'

	return mine
		? 'Список желаемого пуст. Нажми «Добавить».'
		: `Список желаемого у ${user} пока пуст. Подкинь игру через «Добавить».`
})
</script>

<template>
	<ListBar v-model:query="query">
		<UiSwitch v-model="showRemoved" label="Показать удалённые" />
		<!-- the player whose list is shown -->
		<slot />
	</ListBar>

	<div class="table" role="table" :aria-label="`Список желаемого ${user}`">
		<div class="row row--head" role="row">
			<span role="columnheader">Игра</span>
			<span role="columnheader">Добавлена</span>
			<span role="columnheader">Кто добавил</span>
			<span role="columnheader">Действия</span>
		</div>

		<component
			:is="editingId === game.id || !menu.length ? 'div' : UiRowMenu"
			v-for="{ game, removalKind, menu, menuLabel: label } in rows"
			:key="game.id"
			class="row row--body"
			:class="{
				'row--editing': editingId === game.id,
				'row--dead': removalKind,
			}"
			role="row"
			v-bind="
				editingId === game.id || !menu.length ? {} : { items: menu, label }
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
				<UiBadge v-if="removalKind">{{
					removalKind === 'removed' ? 'удалена' : 'начата'
				}}</UiBadge>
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
			<span class="actions" role="cell">
				<template v-if="editingId !== game.id">
					<span
						v-for="action in menu"
						:key="action.label"
						:title="action.disabledReason ?? action.label"
					>
						<UiIconButton
							:icon="action.icon"
							size="sm"
							:label="action.label + ' «' + game.name + '»'"
							:disabled="!!action.disabledReason"
							:aria-description="action.disabledReason"
							@click="action.select"
						/>
					</span>
				</template>
			</span>
		</component>

		<div v-if="!rows.length" class="empty">{{ emptyText }}</div>
	</div>
</template>

<style scoped>
.row--body :deep(.ui-row-menu__kebab) {
	visibility: hidden;
}

.actions {
	display: flex;
	align-items: center;
	gap: 4px;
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
	grid-template-columns:
		minmax(0, 1fr) minmax(88px, 130px) minmax(100px, 200px)
		72px;
	gap: 16px;
	align-items: center;
	box-sizing: border-box;
	padding: 12px 20px;
}

.row--head {
	font: var(--type-label);
	letter-spacing: var(--tracking-label);
	text-transform: uppercase;
	color: var(--text-muted);
	white-space: nowrap;
	background: var(--surface-sunken);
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

.empty {
	padding: 20px;
	color: var(--text-muted);
	border-top: 1px solid var(--border-subtle);
}
</style>
