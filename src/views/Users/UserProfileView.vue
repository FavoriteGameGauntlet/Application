<script setup lang="ts">
import {
	interfacePages as pages,
	resourceInterface,
} from '../../interface/application'
import { computed, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'
import { useRoute, type RouteLocationRaw } from 'vue-router'
import type { Member } from '../../api-facade/contracts'
import PlayerEvents from '../../components/PlayerEvents.vue'
import ResourceTiles from '../../components/ResourceTiles.vue'
import UiBadge from '../../components/ui/UiBadge.vue'
import UiPopover from '../../components/ui/UiPopover.vue'
import UiUserAvatar from '../../components/ui/UiUserAvatar.vue'
import { RouteName } from '../../router/routeNames'
import { useMembersStore } from '../../stores/membersStore'
import { useResourcesStore } from '../../stores/resourcesStore'
import { useSessionStore } from '../../stores/sessionStore'
import { useToastStore } from '../../stores/toastStore'
import { formatHours } from '../../utils/format'
import { userStatusView } from '../../utils/userStatus'

const route = useRoute()
const membersStore = useMembersStore()
const resourcesStore = useResourcesStore()
const canRead = computed(
	() => useSessionStore().season?.access.canRead === true,
)

const login = computed(() => route.params.login as string)
const fromRanking = computed(() => route.query.from === RouteName.Resources)
const backLink = computed<RouteLocationRaw>(() =>
	fromRanking.value
		? {
				name: RouteName.Resources,
				params: { tab: 'points' },
				query: {
					user: route.query.user,
					pointType: route.query.pointType,
					q: route.query.q,
					sort: route.query.sort,
					direction: route.query.direction,
				},
			}
		: {
				name: RouteName.Users,
				query: {
					q: route.query.q,
					status: route.query.status,
					sort: route.query.sort,
					direction: route.query.direction,
					focusMember: route.query.memberRow ? login.value : undefined,
					memberRow: route.query.memberRow,
				},
			},
)
const color = computed(() => membersStore.colorOf(login.value))
const name = computed(() => membersStore.nameOf(login.value))

const member = ref<Member>()
const avatarSrc = computed(() => member.value?.user.avatarUrl)
const avatarAnchor = useTemplateRef<HTMLElement>('avatar-anchor')
const loadedAvatar = ref<string>()
const avatarHovered = ref(false)
const avatarFocused = ref(false)
let avatarLeaveTimer: ReturnType<typeof setTimeout> | undefined

const canPreview = computed(
	() => !!avatarSrc.value && loadedAvatar.value === avatarSrc.value,
)
const previewOpen = computed(
	() => canPreview.value && (avatarHovered.value || avatarFocused.value),
)

const enterAvatarPreview = () => {
	clearTimeout(avatarLeaveTimer)
	avatarHovered.value = true
}

const leaveAvatarPreview = () => {
	clearTimeout(avatarLeaveTimer)
	// Crossing the gap to the popover counts as staying over the preview.
	avatarLeaveTimer = setTimeout(() => (avatarHovered.value = false), 120)
}

const closeAvatarPreview = () => {
	clearTimeout(avatarLeaveTimer)
	avatarHovered.value = false
	avatarFocused.value = false
}

onBeforeUnmount(() => clearTimeout(avatarLeaveTimer))

watch(
	login,
	async (currentLogin, _, onCleanup) => {
		let current = true
		onCleanup(() => (current = false))

		closeAvatarPreview()
		loadedAvatar.value = undefined
		member.value = undefined

		const [loaded] = await Promise.all([
			membersStore.get(currentLogin),
			canRead.value ? resourcesStore.loadUser(currentLogin) : undefined,
		])

		if (current) member.value = loaded
	},
	{ immediate: true },
)

watch(
	() => resourcesStore.visiblePointIds,
	() => {
		if (canRead.value && login.value !== useSessionStore().login)
			resourcesStore
				.loadUser(login.value)
				.catch((e) => useToastStore().error(e))
	},
)
const stats = computed(() => [
	{ label: 'Сыграно', value: formatHours(member.value?.playedSeconds ?? 0) },
	{ label: 'Пройдено', value: member.value?.completedCount ?? 0 },
	{ label: 'Прокруты', value: member.value?.spinsCount ?? 0 },
])
</script>

<template>
	<div class="profile">
		<div class="breadcrumbs">
			<RouterLink :to="backLink">
				{{
					fromRanking
						? resourceInterface.points.children.ranking.label
						: pages.users.label
				}}
			</RouterLink>
			<span>/</span>
			<span class="breadcrumbs__current">{{ name }}</span>
		</div>

		<div
			v-if="member"
			class="header"
			role="region"
			:aria-label="pages['user-detail'].label"
		>
			<span class="header__accent" :style="{ background: color }"></span>

			<span
				ref="avatar-anchor"
				class="header__avatar"
				:tabindex="canPreview ? 0 : undefined"
				:aria-describedby="previewOpen ? 'profile-avatar-preview' : undefined"
				@mouseenter="enterAvatarPreview"
				@mouseleave="leaveAvatarPreview"
				@focus="avatarFocused = true"
				@blur="avatarFocused = false"
			>
				<UiUserAvatar
					title=""
					:name
					:color="color"
					:src="avatarSrc"
					:size="48"
					@image-load="loadedAvatar = $event"
				/>
			</span>

			<UiPopover
				:open="previewOpen"
				:anchor="avatarAnchor"
				:min-width="240"
				@close="closeAvatarPreview"
			>
				<div
					id="profile-avatar-preview"
					role="tooltip"
					:aria-label="pages['user-detail'].children.avatar.label"
					@mouseenter="enterAvatarPreview"
					@mouseleave="leaveAvatarPreview"
				>
					<img
						class="avatar-preview"
						:src="avatarSrc ?? undefined"
						:alt="`Аватар ${name}`"
						@error="loadedAvatar = undefined"
					/>
				</div>
			</UiPopover>

			<div class="header__info">
				<span class="header__name-row">
					<span class="header__name" :title="login">{{ name }}</span>
					<UiBadge :tone="userStatusView[member.status].tone" dot>
						{{ userStatusView[member.status].label }}
					</UiBadge>
				</span>
				<span class="header__now">
					{{ pages['user-detail'].children.currentGame.label }}:
					<span class="header__game">{{
						member.currentGame ?? 'нет игры'
					}}</span>
				</span>
			</div>

			<div class="stats">
				<div v-for="stat in stats" :key="stat.label" class="stat">
					<span class="stat__label">{{ stat.label }}</span>
					<span class="stat__value">{{ stat.value }}</span>
				</div>
			</div>
		</div>

		<div class="grid">
			<ResourceTiles
				v-if="canRead"
				:profile-login="login"
				:resources="resourcesStore.byUser[login]"
			/>

			<PlayerEvents v-if="canRead" :login />
		</div>
	</div>
</template>

<style scoped>
.profile {
	display: flex;
	flex: 1;
	flex-direction: column;
	gap: 20px;
}

.breadcrumbs {
	display: flex;
	align-items: center;
	gap: 8px;
	font: var(--type-label);
	letter-spacing: var(--tracking-label);
	text-transform: uppercase;
	color: var(--text-muted);
}

.breadcrumbs__current {
	color: var(--text-strong);
}

.header {
	position: relative;
	display: flex;
	align-items: center;
	gap: 16px;
	padding: 16px 20px;
	background: var(--surface-card);
	border: 1px solid var(--border-subtle);
	border-radius: var(--radius-lg);
	box-shadow: var(--shadow-1);
}

.header__accent {
	position: absolute;
	top: 0;
	left: 20px;
	width: 40px;
	height: 4px;
	border-radius: 0 0 2px 2px;
}

.header__avatar {
	display: inline-flex;
	flex: none;
	border-radius: var(--radius-sm);
}

.header__avatar:focus-visible {
	box-shadow: var(--shadow-focus);
}

.avatar-preview {
	display: block;
	width: 100%;
	max-height: 224px;
	border-radius: var(--radius-sm);
	object-fit: contain;
}

.header__info {
	display: flex;
	flex: 1;
	flex-direction: column;
	gap: 6px;
	min-width: 0;
}

.header__name-row {
	display: flex;
	align-items: center;
	gap: 10px;
}

.header__name {
	font: var(--type-h3);
	letter-spacing: var(--tracking-display);
	text-transform: uppercase;
	color: var(--text-strong);
}

.header__now {
	font: var(--type-body-sm);
	color: var(--text-muted);
}

.header__game {
	font-weight: 600;
	color: var(--text-strong);
}

.stats {
	display: flex;
	gap: 28px;
}

.stat {
	display: flex;
	flex-direction: column;
	gap: 4px;
	align-items: flex-end;
}

.stat__label {
	font: var(--type-label);
	letter-spacing: var(--tracking-label);
	text-transform: uppercase;
	color: var(--text-muted);
}

.stat__value {
	font: 800 22px / 1 var(--font-display);
	font-variant-numeric: tabular-nums;
	color: var(--text-strong);
}

.grid {
	display: grid;
	flex: 1;
	grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr);
	gap: 20px;
}
</style>
