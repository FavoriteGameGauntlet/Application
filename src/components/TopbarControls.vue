<script setup lang="ts">
import { useResourceCard } from '../composables/useResourceCard'
import { computed, ref, useTemplateRef } from 'vue'
import { useClickOutside } from '../composables/useClickOutside'
import { RouteName } from '../router/routeNames'
import { useAuthStore } from '../stores/authStore'
import { useMembersStore } from '../stores/membersStore'
import NotificationBell from './NotificationBell.vue'
import UiIcon from './ui/UiIcon.vue'
import UiUserAvatar from './ui/UiUserAvatar.vue'
import UserSettingsDialog from './UserSettingsDialog.vue'
import { interfacePages as pages } from '../interface/application'

const { previewPlayer } = useResourceCard()
const { inParty } = defineProps<{ inParty?: boolean }>()

const authStore = useAuthStore()
const membersStore = useMembersStore()

/** the party screen has no session yet, only the stored login */
const login = computed(() => authStore.login ?? '')
/** the name is given per party, so outside of one the menu shows the login */
const name = computed(() =>
	inParty ? membersStore.nameOf(login.value) : login.value,
)

const menuOpen = ref(false)
const userMenu = useTemplateRef('userMenu')
const userTrigger = useTemplateRef<HTMLButtonElement>('userTrigger')

useClickOutside(userMenu, () => (menuOpen.value = false))

const settingsOpen = ref(false)

const onOpenSettings = () => {
	menuOpen.value = false
	settingsOpen.value = true
}

const onCloseSettings = () => {
	settingsOpen.value = false
	userTrigger.value?.focus()
}

const onLogOut = () => {
	menuOpen.value = false
	authStore.logOut()
}
</script>

<template>
	<NotificationBell :in-party @open="menuOpen = false" />
	<div ref="userMenu" class="user-menu">
		<button
			ref="userTrigger"
			v-bind="previewPlayer(inParty && !menuOpen ? login : undefined)"
			type="button"
			class="user-menu__trigger"
			:aria-expanded="menuOpen"
			@click="menuOpen = !menuOpen"
		>
			<UiUserAvatar
				:title="inParty ? '' : name"
				:name
				:color="membersStore.colorOf(login)"
				:src="inParty ? membersStore.avatarOf(login) : undefined"
				:size="28"
			/>
			<span
				class="user-menu__name"
				data-card-label
				:title="inParty ? undefined : name"
				>{{ name }}</span
			>
			<UiIcon name="chevron-down" :size="16" />
		</button>

		<div v-if="menuOpen" class="user-menu__popup">
			<RouterLink
				v-if="inParty"
				class="user-menu__item"
				:to="{ name: RouteName.Parties }"
				@click="menuOpen = false"
			>
				<UiIcon name="arrow-left-right" :size="16" />
				Сменить партию
			</RouterLink>

			<button type="button" class="user-menu__item" @click="onOpenSettings">
				<UiIcon name="settings" :size="16" />
				Настройки
			</button>

			<RouterLink
				class="user-menu__item"
				:to="{ name: RouteName.Feedback }"
				@click="menuOpen = false"
			>
				<UiIcon name="book-open" :size="16" />
				{{ pages.feedback.label }}
			</RouterLink>

			<button type="button" class="user-menu__item" @click="onLogOut">
				<UiIcon name="log-out" :size="16" />
				Выйти
			</button>
		</div>

		<UserSettingsDialog :open="settingsOpen" @close="onCloseSettings" />
	</div>
</template>

<style scoped>
.user-menu {
	position: relative;
}

.user-menu__trigger,
.user-menu__item {
	display: flex;
	align-items: center;
	gap: 10px;
	height: 40px;
	font: 600 14px / 1 var(--font-body);
	color: var(--text-strong);
	border-radius: var(--radius-sm);
	cursor: pointer;
}

.user-menu__trigger {
	padding: 0 10px 0 6px;
}

.user-menu__name {
	max-width: min(24vw, 255px);
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
	line-height: 1.35;
}

.user-menu__trigger:hover,
.user-menu__item:hover {
	background: var(--surface-sunken);
}

.user-menu__popup {
	position: absolute;
	top: 46px;
	right: 0;
	display: flex;
	flex-direction: column;
	width: 200px;
	padding: 4px;
	background: var(--surface-card);
	border: 1px solid var(--border-subtle);
	border-radius: var(--radius-md);
	box-shadow: var(--shadow-3);
}

.user-menu__item {
	width: 100%;
	padding: 0 12px;
	text-decoration: none;
}
</style>
