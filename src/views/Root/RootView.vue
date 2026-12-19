<script setup lang="ts">
import UiIcon from '../../components/ui/UiIcon.vue'
import { partyInterface } from '../../interface/application'
import {
	computed,
	nextTick,
	onBeforeUnmount,
	onMounted,
	ref,
	useTemplateRef,
	watch,
} from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api } from '../../api-facade/api'
import { errorBody } from '../../api-facade/errors'
import UserResourcesPanel from '../../components/UserResourcesPanel.vue'
import UiIconButton from '../../components/ui/UiIconButton.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { vScrollPosition } from '../../composables/useScrollPosition'
import { usePageNavigation } from '../../composables/usePageState'
import { usePresence } from '../../composables/usePresence'
import ConfirmDialog from '../../components/ConfirmDialog.vue'
import { RouteName } from '../../router/routeNames'
import { useCurrentGameStore } from '../../stores/currentGameStore'
import { useJournalStore } from '../../stores/journalStore'
import { useManualStore } from '../../stores/manualStore'
import { useMembersStore } from '../../stores/membersStore'
import { useMiniModeStore } from '../../stores/miniModeStore'
import { useParametersStore } from '../../stores/parametersStore'
import { useResourcesStore } from '../../stores/resourcesStore'
import { useRewardsStore } from '../../stores/rewardsStore'
import { useSessionStore } from '../../stores/sessionStore'
import { useWheelStore } from '../../stores/wheelStore'
import { useTimerStore } from '../../stores/timerStore'
import { useTimerSoundStore } from '../../stores/timerSoundStore'
import { useToastStore } from '../../stores/toastStore'
import AppSidebar from './components/AppSidebar.vue'
import AppTopbar from '../../components/AppTopbar.vue'
import MiniTimer from './components/MiniTimer.vue'
import PartyStartBanner from './components/PartyStartBanner.vue'

const route = useRoute()
const { player, admin, revision, viewport } = usePageNavigation()
const page = computed(
	() =>
		String(route.name) +
		':' +
		(route.name === RouteName.AdminWheel
			? (route.query.tab ?? '')
			: (route.params.login ?? '')),
)
const router = useRouter()
const miniModeStore = useMiniModeStore()
const manualStore = useManualStore()
const rewardsStore = useRewardsStore()
const session = useSessionStore()
const resources = useResourcesStore()
const journal = useJournalStore()
const isReady = ref(false)
const failed = ref(false)
const seconds = ref(0)
const locked = computed(() => session.season?.access.canRead === false)

const layoutMinWidth = 1100
const resourcePanelWidth = 280
const layout = useTemplateRef('layout')
const panelButton = useTemplateRef('panelButton')
const panel = useTemplateRef('panel')
const panelMode = ref<'overlay' | 'pinned' | null>(null)
const pinned = computed(() => panelMode.value === 'pinned')
const narrow = ref(false)

watch(layout, (element, _, onCleanup) => {
	if (!element) return
	const observer = new ResizeObserver(([entry]) => {
		const width = entry.contentRect.width
		if (width) narrow.value = width < layoutMinWidth + resourcePanelWidth
	})
	observer.observe(element)
	onCleanup(() => observer.disconnect())
})

watch(
	() => route.name,
	() => {
		if (!pinned.value) panelMode.value = null
	},
)

watch([isReady, () => session.season?.id, () => session.login], () => {
	panelMode.value = null
})

async function togglePanel() {
	panelMode.value = panelMode.value ? null : 'overlay'
	await nextTick()
	if (panelMode.value) panel.value?.focusClose()
	else panelButton.value?.$el.focus({ preventScroll: true })
}

function onPanelKeydown(event: KeyboardEvent) {
	if (
		!panelMode.value ||
		miniModeStore.isMini ||
		event.key !== 'Escape' ||
		event.defaultPrevented ||
		event.isComposing ||
		document.querySelector('[aria-modal="true"]')
	)
		return
	event.preventDefault()
	void togglePanel()
}

let disposed = false
let checking = false
let deadline = 0
let recheck: ReturnType<typeof setTimeout> | undefined
let requested = false
let reloadGame = false
const scheduleCheck = (delay: number) => {
	clearTimeout(recheck)
	recheck = setTimeout(refreshAccess, delay)
}
let ticker: ReturnType<typeof setInterval> | undefined

usePresence()

function refreshPendingEffects() {
	if (!session.season?.access.canWrite || !session.login) return
	// A failed background check must not block the party or fill the notification history.
	void resources.loadPendingEndChanges(session.login).catch(() => undefined)
}

let lastAccessFailure: string | undefined
const refreshAccess = async () => {
	if (disposed) return
	if (checking) {
		requested = true
		return
	}
	checking = true

	try {
		const season = await api.session.getSeason()
		if (disposed) return

		const now = Date.now()
		deadline =
			now + Date.parse(season.startsAt) - Date.parse(season.access.serverTime)
		seconds.value = Math.max(0, Math.ceil((deadline - now) / 1000))
		const boundary = season.access.beforeStart ? season.startsAt : season.endsAt
		const until = boundary
			? Date.parse(boundary) - Date.parse(season.access.serverTime)
			: 0
		scheduleCheck(until > 0 ? Math.min(30000, Math.max(100, until)) : 30000)
		if (
			session.season &&
			session.season.access.paused !== season.access.paused
		) {
			useTimerStore().clear()
			useTimerSoundStore().stop()
			reloadGame = true
		}
		if (season.access.paused && !session.season?.access.paused) {
			manualStore.resolveReplacement(false)
			useWheelStore().cancelPayment()
			useWheelStore().cancelUse()
		}
		session.setSeason(season)
		if (route.matched.some((r) => r.meta.admin) && !session.isAdmin) {
			await router.replace({ name: RouteName.Home })
			if (disposed) return
		}
		failed.value = false

		if (!season.access.canRead) {
			lastAccessFailure = undefined
			isReady.value = false
			manualStore.resolveReplacement(false)
			if (miniModeStore.isMini) void miniModeStore.toggle()
			return
		}

		if (isReady.value) {
			refreshPendingEffects()
			if (reloadGame) {
				await Promise.all([
					useParametersStore().load(),
					resources.loadPointTypes(),
					useCurrentGameStore().load(),
					resources.loadMine(),
					useMembersStore().load(),
				])
				reloadGame = false
			} else {
				await Promise.all([
					useParametersStore().load(),
					resources.loadPointTypes(),
				])
			}
			lastAccessFailure = undefined
			return
		}

		const me = await api.session.getMe()
		if (disposed) return
		session.me = me
		refreshPendingEffects()

		if (disposed) return
		await Promise.all([
			useParametersStore().load(),
			useMembersStore().load(),
			resources.loadPointTypes(),
			resources.loadMine(),
			useCurrentGameStore().load(),
			rewardsStore.load(),
		])
		lastAccessFailure = undefined
		if (!disposed) isReady.value = true
		reloadGame = false
	} catch (e) {
		if (disposed) return
		scheduleCheck(5000)
		if (!isReady.value && !locked.value) failed.value = true
		// Automatic retries should not fill the notification history.
		const failure = errorBody(e)?.code ?? 'request'
		if (failure !== lastAccessFailure) useToastStore().error(e)
		lastAccessFailure = failure
	} finally {
		checking = false
		if (requested && !disposed) {
			requested = false
			void refreshAccess()
		}
	}
}

const resume = () => {
	if (document.visibilityState === 'visible') {
		reloadGame = isReady.value
		void refreshAccess()
	}
}

watch(() => session.accessRevision, refreshAccess)

// A visibility edit changes earlier events and balances without creating a journal event.
watch(
	() => resources.visiblePointIds,
	() => {
		if (!isReady.value) return
		journal.bump()
		resources.loadUser(session.login).catch((e) => useToastStore().error(e))
	},
)

onMounted(() => {
	useTimerStore().clear()
	session.setSeason(undefined)
	session.me = undefined
	useParametersStore().clear()
	useMembersStore().clear()
	void refreshAccess()
	document.addEventListener('visibilitychange', resume)
	window.addEventListener('focus', resume)
	window.addEventListener('keydown', onPanelKeydown)
	ticker = setInterval(() => {
		if (!session.season?.access.beforeStart || document.hidden) return
		const now = Date.now()
		seconds.value = Math.max(0, Math.ceil((deadline - now) / 1000))
	}, 1000)
})

onBeforeUnmount(() => {
	disposed = true
	clearInterval(ticker)
	clearTimeout(recheck)
	document.removeEventListener('visibilitychange', resume)
	window.removeEventListener('focus', resume)
	window.removeEventListener('keydown', onPanelKeydown)
	manualStore.resolveReplacement(false)
	rewardsStore.reset()
})
</script>

<template>
	<div v-if="locked && session.season" class="layout">
		<div class="main">
			<AppTopbar in-party />
			<PartyStartBanner :season="session.season" :seconds="seconds" />
		</div>
	</div>
	<main v-else-if="failed" class="content">
		<p role="status">Не удалось проверить доступ к партии</p>
		<UiButton type="button" @click="refreshAccess">Повторить</UiButton>
		<UiButton
			variant="secondary"
			type="button"
			@click="router.push({ name: RouteName.Parties })"
		>
			К списку партий
		</UiButton>
	</main>
	<template v-else-if="isReady">
		<MiniTimer v-if="miniModeStore.isMini" />
		<ConfirmDialog
			:location="partyInterface.children.replaceManual"
			:open="manualStore.replacing"
			text="Есть незавершённое ручное изменение. Если продолжить, его черновик будет заменён новым."
			ok-label="Заменить"
			cancel-label="Сохранить черновик"
			@confirm="manualStore.resolveReplacement(true)"
			@close="manualStore.resolveReplacement(false)"
		/>

		<!-- hidden, not removed, so the screen comes back as it was -->
		<div
			v-show="!miniModeStore.isMini"
			ref="layout"
			class="layout"
			:style="{
				'--resource-panel-width': panelMode ? resourcePanelWidth + 'px' : '0px',
			}"
		>
			<AppSidebar v-if="!route.meta.admin" :admin :compact="pinned && narrow" />

			<div class="main">
				<AppTopbar in-party :admin="!!route.meta.admin">
					<RouterLink v-if="route.meta.admin" class="back-player" :to="player"
						><UiIcon name="arrow-left" :size="16" />К игроку</RouterLink
					>
					<UiIconButton
						ref="panelButton"
						class="panel-button"
						type="button"
						icon="panel-left"
						:label="partyInterface.children.resources.label"
						:variant="panelMode ? 'secondary' : 'ghost'"
						:aria-expanded="!!panelMode"
						aria-controls="player-resources"
						@click="togglePanel"
					/>
				</AppTopbar>
				<div class="workspace" :class="{ 'workspace--pinned': pinned }">
					<div
						class="scroll"
						v-scroll-position="viewport(page)"
						:key="revision + ':' + page"
						:class="{
							'scroll--contained':
								route.meta.admin ||
								route.name === RouteName.Games ||
								route.name === RouteName.Manual ||
								route.name === RouteName.Exchanges ||
								route.name === RouteName.Catalog ||
								route.name === RouteName.Resources ||
								route.name === RouteName.Users,
						}"
					>
						<div class="content" :class="{ admin: route.meta.admin }">
							<PartyStartBanner
								v-if="session.season && session.isReadOnly"
								:season="session.season"
								:seconds="seconds"
							/>
							<RouterView
								:key="
									session.isReadOnly && route.name !== RouteName.AdminParameters
										? 'read-' + String(route.name)
										: 'write-' + String(route.name)
								"
							/>
						</div>
					</div>
					<UserResourcesPanel
						v-if="panelMode"
						:key="revision"
						id="player-resources"
						ref="panel"
						class="resource-panel"
						:pinned
						@pin="panelMode = pinned ? 'overlay' : 'pinned'"
						@close="togglePanel"
					/>
				</div>
			</div>
		</div>
	</template>
</template>

<style scoped>
.layout {
	display: flex;
	height: 100%;
	min-width: v-bind('layoutMinWidth + "px"');
	background: var(--surface-page);
}

.main {
	display: flex;
	flex: 1;
	flex-direction: column;
	min-width: 0;
}

.panel-button :deep(.ui-icon) {
	transform: scaleX(-1);
}

.workspace {
	position: relative;
	display: flex;
	flex: 1;
	min-height: 0;
}

.workspace > .resource-panel {
	flex: none;
	width: var(--resource-panel-width);
	z-index: 5;
}

.workspace:not(.workspace--pinned) > .resource-panel {
	position: absolute;
	top: 0;
	right: 0;
	box-shadow: var(--shadow-3);
}

.scroll {
	min-width: 0;
	flex: 1;
	min-height: 0;
	overflow: auto;
}

.content {
	display: flex;
	flex-direction: column;
	gap: 20px;
	min-height: 100%;
	max-width: var(--container-max);
	margin: 0 auto;
	padding: 24px 32px;
}
.scroll--contained {
	overflow: hidden;
}
.scroll--contained > .content {
	height: 100%;
	min-height: 0;
}

.back-player {
	display: flex;
	align-items: center;
	gap: var(--space-2);
	height: var(--form-control-height);
	padding-inline: var(--space-2);
	border-radius: var(--radius-sm);
	font: var(--type-body-sm);
	font-weight: 600;
	text-decoration: none;
	white-space: nowrap;
}
.back-player:hover {
	color: var(--text-strong);
	background: var(--surface-sunken);
	text-decoration: underline;
	text-decoration-color: var(--accent);
}
.content.admin {
	padding: 0 var(--space-5) var(--space-4);
	gap: var(--space-2);
	max-width: calc(var(--container-max) + 2 * var(--space-5));
}
</style>
