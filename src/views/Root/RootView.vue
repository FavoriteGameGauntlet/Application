<script setup lang="ts">
import { partyInterface } from '../../interface/application'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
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
const showMembers = computed(
	() => route.name === RouteName.Users || route.name === RouteName.UserDetail,
)
let disposed = false
let checking = false
let deadline = 0
let nextCheck = 0
let ticker: ReturnType<typeof setInterval> | undefined

usePresence()

const refreshAccess = async () => {
	if (checking || disposed) return
	checking = true

	try {
		const season = await api.session.getSeason()
		if (disposed) return

		const now = Date.now()
		deadline =
			now + Date.parse(season.startsAt) - Date.parse(season.access.serverTime)
		seconds.value = Math.max(0, Math.ceil((deadline - now) / 1000))
		nextCheck = now + Math.min(30000, Math.max(2000, deadline - now))
		session.season = season
		failed.value = false

		if (!season.access.canRead) {
			isReady.value = false
			manualStore.resolveReplacement(false)
			return
		}

		if (isReady.value) return

		const me = await api.session.getMe()
		if (disposed) return
		session.me = me

		if (route.matched.some((r) => r.meta.admin) && !me.isAdmin) {
			await router.replace({ name: RouteName.Home })
		}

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
	} catch (e) {
		if (disposed) return
		nextCheck = Date.now() + 5000
		if (!isReady.value && !locked.value) {
			failed.value = true
			useToastStore().error(e)
		}
	} finally {
		checking = false
	}
}

const resume = () => {
	if (document.visibilityState === 'visible') void refreshAccess()
}

onMounted(() => {
	session.season = undefined
	session.me = undefined
	useParametersStore().parameters = []
	useMembersStore().clear()
	void refreshAccess()
	document.addEventListener('visibilitychange', resume)
	window.addEventListener('focus', resume)
	ticker = setInterval(() => {
		if (!session.season?.access.beforeStart || document.hidden) return
		const now = Date.now()
		seconds.value = Math.max(0, Math.ceil((deadline - now) / 1000))
		if (now >= nextCheck) void refreshAccess()
	}, 1000)
})

onBeforeUnmount(() => {
	disposed = true
	clearInterval(ticker)
	document.removeEventListener('visibilitychange', resume)
	window.removeEventListener('focus', resume)
	manualStore.resolveReplacement(false)
	rewardsStore.reset()
})
</script>

<template>
	<main v-if="locked && session.season" class="content">
		<PartyStartBanner :season="session.season" :seconds="seconds" />
		<RouterView v-if="showMembers" />
	</main>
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

				<div class="scroll">
					<div class="content">
						<PartyStartBanner
							v-if="session.season?.access.beforeStart && !session.isAdmin"
							:season="session.season"
							:seconds="seconds"
						/>
						<RouterView />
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
</style>
