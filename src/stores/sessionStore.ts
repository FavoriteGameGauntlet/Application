import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import type { Me, Season } from '../api-facade/contracts'
import { StoreName } from '../enums/storeName'
import { hasPartyAdminRights } from '../utils/partyRole'

export const useSessionStore = defineStore(StoreName.Session, () => {
	const me = ref<Me>()
	const season = ref<Season>()
	const login = computed(() => me.value?.login ?? '')
	const isAdmin = computed(() => hasPartyAdminRights(season.value?.role))
	const isCreator = computed(() => season.value?.role === 'creator')
	const isReadOnly = computed(
		() =>
			season.value?.access.canRead === true && !season.value.access.canWrite,
	)
	const readOnlyReason = computed(() =>
		!isReadOnly.value
			? undefined
			: season.value?.access.paused
				? 'Партия окончена'
				: 'Изменения доступны после старта',
	)

	const now = ref(Date.now())
	const tick = () => {
		now.value = Date.now()
	}
	const origin = ref(0)
	const gameOrigin = ref(0)
	const stopAt = ref(Infinity)
	const gameTimeAt = (time: number) =>
		gameOrigin.value + Math.max(0, Math.min(time, stopAt.value) - origin.value)
	const serverNow = computed(() =>
		season.value
			? Date.parse(season.value.access.serverTime) + now.value - origin.value
			: now.value,
	)
	const gameTime = computed(() => gameTimeAt(now.value))
	const waitingForEndCheck = computed(() => now.value >= stopAt.value)
	const setSeason = (value: Season | undefined) => {
		tick()
		const t = now.value
		const continued =
			season.value &&
			value?.id === season.value.id &&
			!season.value.access.paused &&
			!value.access.paused
		gameOrigin.value = continued
			? gameOrigin.value + Math.max(0, t - origin.value)
			: gameTimeAt(t)
		origin.value = t
		season.value = value
		const untilEnd = value?.endsAt
			? Date.parse(value.endsAt) - Date.parse(value.access.serverTime)
			: 0
		// Hold the clock at the scheduled end until the server confirms whether gameplay continues.
		stopAt.value = value?.access.paused
			? t
			: untilEnd > 0
				? t + untilEnd
				: Infinity
	}
	// RootView briefly clears the session while reloading the same party.
	const pageRevision = ref(0)
	const clearPageState = () => {
		pageRevision.value++
	}
	let lastParty: number | undefined
	let lastLogin: string | undefined
	let lastRole: Season['role'] | undefined
	watch(
		[
			login,
			() => season.value?.id,
			() => season.value?.role,
			() => season.value?.access.canRead,
		],
		([user, id, role, canRead]) => {
			if (id == null) return
			if (
				!canRead ||
				(lastParty != null && lastParty !== id) ||
				(user && lastLogin && lastLogin !== user) ||
				(lastRole && role !== lastRole)
			)
				clearPageState()
			lastParty = id
			lastRole = role
			if (user) lastLogin = user
		},
		{ flush: 'sync' },
	)
	const accessRevision = ref(0)
	const invalidateAccess = () => {
		accessRevision.value++
	}
	return {
		me,
		season,
		setSeason,
		login,
		isAdmin,
		isCreator,
		isReadOnly,
		readOnlyReason,
		tick,
		serverNow,
		gameTime,
		gameTimeAt,
		waitingForEndCheck,
		pageRevision,
		clearPageState,
		accessRevision,
		invalidateAccess,
	}
})
