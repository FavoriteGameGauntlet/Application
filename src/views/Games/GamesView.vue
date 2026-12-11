<script setup lang="ts">
import { nameMaxLength } from '../../constants/nameLimits'
import { computed, ref, watch } from 'vue'
import FormDialog from '../../components/FormDialog.vue'
import type { FormField, FormValues } from '../../components/formDialog'
import UiPageHeader from '../../components/ui/UiPageHeader.vue'
import UiBadge from '../../components/ui/UiBadge.vue'
import UiButton from '../../components/ui/UiButton.vue'
import gamesHeaderUrl from './games-header.svg?no-inline'
import UiPicker from '../../components/ui/UiPicker.vue'
import UiTabs from '../../components/ui/UiTabs.vue'
import { useCompletedStore } from '../../stores/completedStore'
import { useMembersStore } from '../../stores/membersStore'
import { useSessionStore } from '../../stores/sessionStore'
import { useWishlistStore } from '../../stores/wishlistStore'
import CompletedTab from './components/CompletedTab.vue'
import WishlistTab from './components/WishlistTab.vue'
import { interfacePages as pages } from '../../interface/application'

const page = pages.games
const tabs = [page.children.wishlist.label, page.children.completed.label]

const membersStore = useMembersStore()
const sessionStore = useSessionStore()
const wishlistStore = useWishlistStore()
const completedStore = useCompletedStore()

const tab = ref(tabs[0])

/** the current user comes first, the list opens on their own games */
const users = computed(() => [
	{
		value: sessionStore.login,
		label: membersStore.nameOf(sessionStore.login),
	},
	...membersStore.users
		.filter((p) => p.login !== sessionStore.login)
		.map((p) => ({ value: p.login, label: membersStore.nameOf(p.login) })),
])

/** whose lists the tabs show */
const user = ref(sessionStore.login)

const mine = computed(() => user.value === sessionStore.login)

const isWishlistTab = computed(() => tab.value === page.children.wishlist.label)

const count = computed(() =>
	isWishlistTab.value
		? (wishlistStore.lists[user.value]?.length ?? 0) +
			(wishlistStore.removed[user.value]?.length ?? 0)
		: (completedStore.lists[user.value]?.length ?? 0),
)

const addInitial: FormValues = { name: '' }

const isAdding = ref(false)
const addError = ref<string>()
watch(
	() => sessionStore.isReadOnly,
	(readOnly) => {
		if (readOnly) isAdding.value = false
	},
)
/** the name that the backend refused, so a new text takes the message away */
let refusedName = ''

const addOwner = computed(() => (mine.value ? '' : ` ${user.value}`))

const addFields = computed<FormField[]>(() => [
	{
		key: 'name',
		maxLength: nameMaxLength,
		label: 'Название',
		required: 'название',
		error: addError.value,
	},
])

const openAdd = () => {
	if (wishlistStore.addReason(user.value)) return
	addError.value = undefined
	isAdding.value = true
}

const onAddChange = (values: FormValues) => {
	if (String(values.name).trim() !== refusedName) addError.value = undefined
}

const onAdd = async (values: FormValues) => {
	if (wishlistStore.addReason(user.value)) return
	const name = String(values.name).trim()
	const result = await wishlistStore.add(user.value, name)

	refusedName = name

	if (result === 'added') {
		isAdding.value = false
	} else if (result === 'exists') {
		addError.value = `${name} уже в списке желаемого${addOwner.value}.`
	} else if (result === 'picked') {
		addError.value = `${name} уже выбирали${addOwner.value ? ` у${addOwner.value}` : ''}.`
	}
}
</script>

<template>
	<div class="games">
		<UiPageHeader :location="page" :motif="`${gamesHeaderUrl}#games-header`" />

		<UiTabs v-model="tab" :items="tabs" />

		<component :is="isWishlistTab ? WishlistTab : CompletedTab" :user :mine>
			<template #title>
				<h2>{{ tab }}</h2>
				<UiBadge>Количество: {{ count }}</UiBadge>
				<UiButton
					v-if="isWishlistTab"
					class="games__add"
					icon="plus"
					:disabled="!!wishlistStore.addReason(user)"
					:title="wishlistStore.addReason(user)"
					@click="openAdd"
					>Добавить</UiButton
				>
			</template>
			<div class="player">
				<UiPicker
					v-model="user"
					label="Игрок"
					:options="users"
					:title="membersStore.nameOf(user)"
				/>
			</div>
		</component>
	</div>

	<FormDialog
		:location="page.children.wishlist.children.add"
		:open="isAdding"
		:subtitle="addOwner ? `В список желаемого${addOwner}` : undefined"
		:sections="[{ fields: addFields }]"
		:initial="addInitial"
		submit-label="Добавить"
		@close="isAdding = false"
		@change="onAddChange"
		@save="onAdd"
	/>
</template>

<style scoped>
.games {
	display: flex;
	flex-direction: column;
	gap: var(--space-4);
	flex: 1;
	min-height: 0;
}

h2 {
	margin: 0;
	font: var(--type-h4);
	color: var(--text-strong);
}
.games__add {
	margin-left: auto;
}
.games :deep(.list-bar) {
	padding: var(--space-4);
	background: var(--surface-card);
	border: 1px solid var(--border-subtle);
	border-radius: var(--radius-lg);
	align-items: flex-end;
	gap: var(--space-4);
}
.games :deep(.list-bar__search) {
	width: min(210px, 100%);
	margin-left: auto;
}
.games :deep(.state-filter) {
	width: min(224px, 100%);
}
.player {
	width: min(100%, 224px);
}
</style>
