<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { Member, UserStatus } from '../../api-facade/contracts'
import FilterPanel from '../../components/FilterPanel.vue'
import MemberIdentity from '../../components/MemberIdentity.vue'
import UiBadge from '../../components/ui/UiBadge.vue'
import UiButton from '../../components/ui/UiButton.vue'
import UiCountBadge from '../../components/ui/UiCountBadge.vue'
import UiPageHeader from '../../components/ui/UiPageHeader.vue'
import UiPicker from '../../components/ui/UiPicker.vue'
import UiRowMenu, { type RowMenuItems } from '../../components/ui/UiRowMenu.vue'
import UiScrollArea from '../../components/ui/UiScrollArea.vue'
import { interfacePages } from '../../interface/application'
import { RouteName } from '../../router/routeNames'
import { useMembersStore } from '../../stores/membersStore'
import { useSessionStore } from '../../stores/sessionStore'
import { useToastStore } from '../../stores/toastStore'
import { formatDuration } from '../../utils/format'
import { userStatusView } from '../../utils/userStatus'
import usersHeaderUrl from './users-header.svg?no-inline'

const location = interfacePages.users
const route = useRoute()
const router = useRouter()
const membersStore = useMembersStore()
const sessionStore = useSessionStore()
const toast = useToastStore()
const scrollArea =
	useTemplateRef<InstanceType<typeof UiScrollArea>>('scrollArea')

const statusLabels: Record<UserStatus | 'all', string> = {
	all: 'Все участники',
	playing: 'Играют',
	paused: 'На паузе',
	offline: 'Не в сети',
}
const statusOptions = Object.entries(statusLabels).map(([value, label]) => ({
	value,
	label,
}))
const query = ref(typeof route.query.q === 'string' ? route.query.q : '')
const status = ref(
	statusOptions.find(({ value }) => value === route.query.status)?.value ??
		'all',
)

const members = computed(() =>
	[...membersStore.list].sort((a, b) => b.playedSeconds - a.playedSeconds),
)
const maxPlayed = computed(() => members.value[0]?.playedSeconds ?? 0)
const rows = computed(() => {
	const q = query.value.trim().toLowerCase()
	return members.value.filter(
		(m) =>
			(status.value === 'all' || m.status === status.value) &&
			(!q ||
				m.user.login.toLowerCase().includes(q) ||
				m.displayName?.toLowerCase().includes(q)),
	)
})

const share = (member: Member) =>
	maxPlayed.value ? `${(member.playedSeconds / maxPlayed.value) * 100}%` : '0'

function profileLink(member: Member, fromMenu = false) {
	return {
		name: RouteName.UserDetail,
		params: { login: member.user.login },
		query: {
			q: query.value || undefined,
			status: status.value === 'all' ? undefined : status.value,
			memberRow: fromMenu ? 'menu' : 'name',
		},
	}
}

function menuOf(member: Member): RowMenuItems {
	return [
		{
			label: 'Открыть профиль',
			icon: 'user',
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

watch([status, query], () => scrollArea.value?.el?.scrollTo({ top: 0 }))

onMounted(() => {
	const login = route.query.focusMember
	if (typeof login === 'string') {
		const row = scrollArea.value?.el?.querySelector(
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
	<div class="users">
		<UiPageHeader :location :motif="`${usersHeaderUrl}#users-header`" />

		<FilterPanel
			v-model:query="query"
			:aria-label="location.children.filters.label"
		>
			<UiPicker v-model="status" label="Статус" :options="statusOptions" />
		</FilterPanel>

		<section class="members-panel" aria-labelledby="members-title">
			<header class="members-panel__title">
				<h2 id="members-title">{{ location.children.list.label }}</h2>
				<UiCountBadge
					v-if="!failed && (!loading || members.length)"
					:value="rows.length"
					role="status"
				/>
			</header>

			<UiScrollArea ref="scrollArea" class="members-scroll">
				<div
					role="table"
					:aria-label="location.children.list.label"
					:aria-busy="loading"
				>
					<div class="row row--head" role="row">
						<span role="columnheader">Игрок</span>
						<span role="columnheader">Статус</span>
						<span role="columnheader">Текущая игра</span>
						<span role="columnheader" aria-sort="descending"
							>Сыграно <span aria-hidden="true">↓</span></span
						>
						<span role="columnheader" class="right">Пройдено</span>
						<span role="columnheader" class="right">Прокруты</span>
						<span
							class="actions-heading"
							role="columnheader"
							aria-label="Действия"
						></span>
					</div>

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
									:title="member.displayName ?? member.user.login"
									@click.stop
								>
									<MemberIdentity :member>
										<UiBadge
											v-if="member.user.login === sessionStore.login"
											tone="accent"
											>ты</UiBadge
										>
									</MemberIdentity>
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
							<span class="played" role="cell">
								<span class="num">{{
									formatDuration(member.playedSeconds)
								}}</span>
								<span class="meter" aria-hidden="true">
									<i class="meter__fill" :style="{ width: share(member) }"></i>
								</span>
							</span>
							<span class="num right" role="cell">{{
								member.completedCount
							}}</span>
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
				</div>
			</UiScrollArea>
		</section>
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

.members-panel {
	display: flex;
	flex: 1;
	flex-direction: column;
	min-height: 0;
	overflow: hidden;
	background: var(--surface-card);
	border: 1px solid var(--border-subtle);
	border-radius: var(--radius-lg);
	box-shadow: var(--shadow-1);
}

.members-panel__title {
	display: flex;
	flex-shrink: 0;
	align-items: center;
	justify-content: space-between;
	gap: var(--space-2);
	padding: var(--space-5);
}

h2 {
	margin: 0;
	font: var(--type-h4);
	color: var(--text-strong);
}

.row {
	display: grid;
	grid-template-columns:
		minmax(0, 1.5fr) 100px minmax(0, 1.3fr) minmax(126px, 1fr)
		78px 78px;
	gap: var(--space-3);
	align-items: center;
	box-sizing: border-box;
	min-width: 776px;
	padding: var(--space-3) 68px var(--space-3) var(--space-5);
}

.row--head {
	position: sticky;
	z-index: 1;
	top: 0;
	min-height: 40px;
	font: var(--type-label);
	letter-spacing: var(--tracking-label);
	text-transform: uppercase;
	color: var(--text-muted);
	white-space: nowrap;
	background: var(--surface-sunken);
}

.actions-heading {
	position: absolute;
	right: 16px;
	width: 32px;
}

.row--body {
	min-height: 64px;
	border-top: 1px solid var(--border-subtle);
	cursor: pointer;
}

.row--body:not(.row--me):is(:hover, :focus-within) {
	background: var(--surface-sunken);
}

.row--me {
	background: var(--accent-soft);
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

.right {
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
