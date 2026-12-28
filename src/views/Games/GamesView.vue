<script setup lang="ts">
import { providePageTab, usePageState } from '../../composables/usePageState'
import { nameField } from '../../components/formDialog'
import { computed, ref, watch } from 'vue'
import FormDialog from '../../components/FormDialog.vue'
import type { FormField, FormValues } from '../../components/formDialog'
import UiPageHeader from '../../components/ui/UiPageHeader.vue'
import gamesHeaderUrl from './games-header.svg?no-inline'
import UiPicker from '../../components/ui/UiPicker.vue'
import UiTableHeader from '../../components/ui/UiTableHeader.vue'
import UiTabs from '../../components/ui/UiTabs.vue'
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

const tab = usePageState('tab', tabs[0])

/** the current user comes first, the list opens on their own games */
const users = computed(() => [
	{
		value: sessionStore.login,
		pinned: true,
		resource: { kind: 'player' as const, login: sessionStore.login },
		label: membersStore.nameOf(sessionStore.login),
	},
	...membersStore.userOptions.filter((p) => p.value !== sessionStore.login),
])

/** whose lists the tabs show */
const user = usePageState('user', sessionStore.login)

providePageTab(() => tab.value)
watch(
	users,
	(options) => {
		if (!options.some((option) => option.value === user.value))
			user.value = sessionStore.login
	},
	{ immediate: true },
)
const mine = computed(() => user.value === sessionStore.login)

const isWishlistTab = computed(() => tab.value === page.children.wishlist.label)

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
		...nameField,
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
			<template #header="{ count }">
				<UiTableHeader
					:title="tab"
					:count
					count-label="Количество игр"
					:add-label="isWishlistTab ? 'Добавить' : undefined"
					:add-disabled-reason="
						isWishlistTab ? wishlistStore.addReason(user) : undefined
					"
					@add="openAdd"
				/>
			</template>
			<UiPicker v-model="user" label="Игрок" :options="users" />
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

/* Let the summary badges wrap beside the pickers, even with no room for a full search. */
.games :deep(.filter-panel__controls) {
	flex-wrap: nowrap;
}
</style>
