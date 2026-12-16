<script setup lang="ts">
import { partyInterface } from '../../interface/application'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api } from '../../api-facade/api'
import UiButton from '../../components/ui/UiButton.vue'
import { usePresence } from '../../composables/usePresence'
import ConfirmDialog from '../../components/ConfirmDialog.vue'
import { RouteName } from '../../router/routeNames'
import { useCurrentGameStore } from '../../stores/currentGameStore'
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
import AppTopbar from './components/AppTopbar.vue'
import MiniTimer from './components/MiniTimer.vue'
import PartyStartBanner from './components/PartyStartBanner.vue'

const route = useRoute()
const router = useRouter()
const miniModeStore = useMiniModeStore()
const manualStore = useManualStore()
const rewardsStore = useRewardsStore()
const session = useSessionStore()
const isReady = ref(false)
const failed = ref(false)
const seconds = ref(0)
const locked = computed(() => session.season?.access.canRead === false)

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
			isReady.value = false
			manualStore.resolveReplacement(false)
			if (miniModeStore.isMini) void miniModeStore.toggle()
			return
		}

		if (isReady.value) {
			if (reloadGame) {
				await Promise.all([
					useParametersStore().load(),
					useCurrentGameStore().load(),
					useResourcesStore().loadMine(),
					useMembersStore().load(),
				])
				reloadGame = false
			} else {
				await useParametersStore().load()
			}
			return
		}

		const me = await api.session.getMe()
		if (disposed) return
		session.me = me

		if (disposed) return
		await Promise.all([
			useParametersStore().load(),
			useMembersStore().load(),
			useResourcesStore().loadPointTypes(),
			useResourcesStore().loadMine(),
			useCurrentGameStore().load(),
			rewardsStore.load(),
		])
		if (!disposed) isReady.value = true
		reloadGame = false
	} catch (e) {
		if (disposed) return
		scheduleCheck(5000)
		if (!isReady.value && !locked.value) {
			failed.value = true
			useToastStore().error(e)
		}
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

onMounted(() => {
	useTimerStore().clear()
	session.setSeason(undefined)
	session.me = undefined
	useParametersStore().clear()
	useMembersStore().clear()
	void refreshAccess()
	document.addEventListener('visibilitychange', resume)
	window.addEventListener('focus', resume)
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
	manualStore.resolveReplacement(false)
	rewardsStore.reset()
})
</script>

<template>
	<div v-if="locked && session.season" class="layout">
		<div class="main">
			<AppTopbar />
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
		<div v-show="!miniModeStore.isMini" class="layout">
			<AppSidebar />

			<div class="main">
				<AppTopbar />

				<div
					class="scroll"
					:class="{
						'scroll--contained':
							route.name === RouteName.AdminParameters ||
							route.name === RouteName.Games ||
							route.name === RouteName.Manual ||
							route.name === RouteName.Exchanges ||
							route.name === RouteName.Resources ||
							route.name === RouteName.Users,
					}"
				>
					<div class="content">
						<PartyStartBanner
							v-if="session.season && session.isReadOnly"
							:season="session.season"
							:seconds="seconds"
						/>
						<RouterView
							:key="
								session.isReadOnly && route.name !== RouteName.AdminParameters
									? 'read'
									: 'write'
							"
						/>
					</div>
				</div>
			</div>
		</div>
	</template>
</template>

<style scoped>
.layout {
	display: flex;
	height: 100%;
	min-width: 1100px;
	background: var(--surface-page);
}

.main {
	display: flex;
	flex: 1;
	flex-direction: column;
	min-width: 0;
}

.scroll {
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
.scroll--contained > .content > :first-child:not(:last-child) {
	flex: none;
}
</style>
