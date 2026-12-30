import { compareNames } from '../utils/alphabetical'
import { wheelMinimumCode, wheelMinimumReason } from '../utils/wheelMinimum'
import { useParametersStore } from './parametersStore'
import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { api } from '../api-facade/api'
import type {
	ItemUse,
	Payment,
	WheelGroup,
	WheelSpinResult,
} from '../api-facade/contracts'
import type { UseSubject } from '../components/UseDialog.vue'
import { usePersistentRef } from '../composables/usePersistentRef'
import { StoreName } from '../enums/storeName'
import { StoreKey } from '../services/persistentStorage'
import { needsUseForm } from '../utils/itemUse'
import {
	buildPayment,
	isPicked,
	paymentChoices,
	type PaymentChoice,
} from '../utils/payment'
import { RouteName } from '../router/routeNames'
import { router } from '../router/router'
import { useCurrentGameStore } from './currentGameStore'
import { useJournalStore } from './journalStore'
import { useManualStore } from './manualStore'
import { useMembersStore } from './membersStore'
import { useResourcesStore } from './resourcesStore'
import { useSessionStore } from './sessionStore'
import { useToastStore } from './toastStore'
import { useWishlistStore } from './wishlistStore'

export type WheelTab = 'points' | 'games'

export enum WheelFormat {
	Tape = 'tape',
	Mosaic = 'mosaic',
}

export enum WheelAnimationMode {
	Skip = 'skip',
	Button = 'button',
	Play = 'play',
}

const REROLL_START_DELAY_MS = 350

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export const useWheelStore = defineStore(StoreName.Wheel, () => {
	const tab = ref<WheelTab>('points')
	const groups = ref<WheelGroup[]>([])
	/** the selected group of the «points» tab */
	const groupId = ref<number>()
	/** the selected group of the «games» tab */
	const gameGroupId = ref<number>()

	const spinning = ref(false)
	const result = ref<WheelSpinResult | null>(null)
	const landing = ref<WheelSpinResult | null>(null)
	const { state: storedFormat, isReady: formatReady } = usePersistentRef(
		StoreKey.WheelFormat,
	)
	const format = computed(() =>
		storedFormat.value === WheelFormat.Mosaic
			? WheelFormat.Mosaic
			: WheelFormat.Tape,
	)
	const setFormat = (value: WheelFormat) => {
		storedFormat.value = value
	}
	const activeFormat = ref(WheelFormat.Tape)
	const displayFormat = computed(() =>
		spinning.value ? activeFormat.value : format.value,
	)

	const activeAnimation = ref(WheelAnimationMode.Play)
	const animating = computed(
		() => spinning.value && activeAnimation.value !== WheelAnimationMode.Skip,
	)
	const { state: storedAnimationMode, isReady: animationModeReady } =
		usePersistentRef(StoreKey.WheelAnimation)
	const animationMode = computed(() => {
		const mode = storedAnimationMode.value
		return mode === WheelAnimationMode.Skip ||
			mode === WheelAnimationMode.Button
			? mode
			: WheelAnimationMode.Play
	})
	const setAnimationMode = (mode: WheelAnimationMode) => {
		storedAnimationMode.value = mode
	}
	const canSkipAnimation = computed(
		() =>
			!!landing.value && activeAnimation.value === WheelAnimationMode.Button,
	)
	const { state: storedCharge, isReady: chargeSettingReady } = usePersistentRef(
		StoreKey.WheelCharge,
	)
	const chargeEnabled = computed(() => storedCharge.value !== false)
	const setChargeEnabled = (enabled: boolean) => {
		storedCharge.value = enabled
	}
	let onLanded: (() => void) | undefined
	let viewOpen = false
	/** the groups or the spin of the selected group are on their way: the screen draws no cards until they are here */
	const loading = ref(false)
	/** the number of the last `restore`, an older one that comes back late is dropped */
	let restoreSeq = 0
	/** the cost rows with the copies to pick from, set while the choice dialog is open */
	const pendingChoices = ref<PaymentChoice[] | null>(null)
	/** the item that fell as a use, set while the user picks its entries, players and copies */
	const pendingUse = ref<UseSubject>()
	/** what the user picked in the dialog above, kept until the apply is done */
	const pickedUse = ref<ItemUse>()

	const changeGroups = computed(() =>
		groups.value.filter((g) => g.kind === 'changes').sort(compareNames),
	)

	/** the wishlist goes first, then the groups of games of the party */
	const gameGroups = computed(() =>
		groups.value
			.filter((g) => g.kind !== 'changes')
			.sort(
				(a, b) =>
					Number(b.kind === 'wishlist') - Number(a.kind === 'wishlist') ||
					compareNames(a, b),
			),
	)

	/** the selected source of the current tab */
	const group = computed(() =>
		(tab.value === 'games' ? gameGroups.value : changeGroups.value).find(
			(g) =>
				g.id === (tab.value === 'games' ? gameGroupId.value : groupId.value),
		),
	)

	/** the spin kept on the server, when it was made from the selected group */
	const shownResult = computed(() =>
		result.value?.source.groupId === group.value?.id ? result.value : null,
	)

	/** Keep the pool tied to the spin while it animates or displays its result. */
	const pool = computed(() => {
		const spun = landing.value ?? shownResult.value

		if (spun) return spun.entries

		return group.value?.kind === 'wishlist'
			? useWishlistStore().mine.map((g) => g.name)
			: (group.value?.entries.map((e) => e.name) ?? [])
	})

	const lastSpinAt = ref<Record<string, number>>({})
	const session = useSessionStore(),
		parameters = useParametersStore()
	const scope = computed(() =>
		JSON.stringify([session.season?.id, session.login]),
	)
	watch(
		() => session.pageRevision,
		() => {
			tab.value = 'points'
			groupId.value = undefined
			gameGroupId.value = undefined
		},
	)
	function rememberSpin(key: string, spin: WheelSpinResult) {
		lastSpinAt.value[key] = Math.max(
			lastSpinAt.value[key] ?? 0,
			Date.parse(spin.rolledDate),
		)
	}
	const availableCount = (g: WheelGroup) =>
		g.kind === 'wishlist' ? useWishlistStore().mine.length : g.entries.length
	const applying = ref(false)
	const reasonToSpin = (
		kind: WheelGroup['kind'],
		count: number,
	): string | undefined => {
		const cooldown = parameters.number('WheelSpinCooldownSeconds') ?? 0
		const wait = Math.ceil(
			((lastSpinAt.value[scope.value] ?? 0) +
				cooldown * 1000 -
				session.serverNow) /
				1000,
		)
		if (wait > 0) return `Следующее вращение через ${wait} с`
		return wheelMinimumReason(count, parameters.number(wheelMinimumCode[kind]))
	}
	const spinReason = computed(
		() =>
			group.value &&
			reasonToSpin(group.value.kind, availableCount(group.value)),
	)
	const wishlistSpinReason = computed((): string | undefined =>
		reasonToSpin('wishlist', useWishlistStore().mine.length),
	)
	const resultGroup = computed(() => {
		const source = result.value?.source

		return source && groups.value.find((g) => g.id === source.groupId)
	})

	/** the item that fell, with its entries; the names of the items of a party are unique */
	const resultEntry = computed(() =>
		resultGroup.value?.entries.find(
			(e) => e.name === result.value?.result.name,
		),
	)

	/** applying the result starts the game instead of granting changes */
	const resultStartsGame = computed(() => resultGroup.value?.kind !== 'changes')

	let groupsRequest = 0
	const loadGroups = async () => {
		const request = ++groupsRequest
		const key = scope.value
		const rows = await api.wheel.groups()
		if (request !== groupsRequest || key !== scope.value) return
		groups.value = rows
		if (!changeGroups.value.some((g) => g.id === groupId.value))
			groupId.value = changeGroups.value[0]?.id
		if (!gameGroups.value.some((g) => g.id === gameGroupId.value))
			gameGroupId.value = gameGroups.value[0]?.id
	}
	const load = () => Promise.all([loadGroups(), useWishlistStore().loadMine()])

	/** shows the spin the server keeps for the selected group, after a restart or a switch for example */
	const restore = async () => {
		const selected = group.value
		const seq = ++restoreSeq
		const key = scope.value

		if (!selected || spinning.value) {
			loading.value = false
			return
		}

		loading.value = true

		try {
			const last = await api.wheel.lastSpin({
				groupId: selected.id,
				kind: selected.kind,
			})

			// a later switch or a spin took over while the answer was on its way
			if (seq !== restoreSeq) return

			if (last) rememberSpin(key, last)
			result.value = last
		} catch (e) {
			if (seq === restoreSeq) useToastStore().error(e)
		} finally {
			if (seq === restoreSeq) loading.value = false
		}
	}

	/** the screen opens empty and draws the groups and the spin of the selected one once, so a shown spin does not blink in */
	const open = async () => {
		viewOpen = true
		loading.value = true

		try {
			await load()
		} catch (e) {
			loading.value = false
			useToastStore().error(e)
			return
		}

		await restore()
	}

	/** «Сбросить»: the result goes from the screen and from the server */
	const discardResult = async () => {
		if (useSessionStore().isReadOnly) return

		const discarded = result.value

		if (!discarded) return

		try {
			await api.wheel.discard(discarded.source.groupId)
			result.value = null
		} catch (e) {
			useToastStore().error(e)
		}
	}

	const setTab = (value: WheelTab) => {
		if (spinning.value) return

		tab.value = value
		void restore()
	}

	const setGroup = (id: number) => {
		if (spinning.value) return

		if (tab.value === 'games') {
			gameGroupId.value = id
		} else {
			groupId.value = id
		}

		void restore()
	}

	const landed = () => {
		if (!landing.value) return

		result.value = landing.value
		landing.value = null
		spinning.value = false
		onLanded?.()
		onLanded = undefined
	}

	const close = () => {
		viewOpen = false
		landed()
	}

	const roll = (spin: WheelSpinResult) =>
		new Promise<void>((resolve) => {
			onLanded = resolve
			landing.value = spin
			if (!animating.value || !viewOpen) landed()
		})

	const spin = async () => {
		if (useSessionStore().isReadOnly) return

		const source = group.value
		const key = scope.value

		if (spinReason.value) {
			useToastStore().show('Вращение недоступно', spinReason.value, 'info')
			return
		}
		if (spinning.value || applying.value || !source || !pool.value.length)
			return

		// a spin replaces whatever a restore of the group is still bringing
		restoreSeq++
		loading.value = false
		activeFormat.value = format.value
		activeAnimation.value = animationMode.value
		spinning.value = true
		result.value = null

		try {
			const spin = await api.wheel.spin({
				groupId: source.id,
				kind: source.kind,
			})
			rememberSpin(key, spin)
			await roll(spin)
		} catch (e) {
			spinning.value = false
			useToastStore().error(e)
		}
	}

	/** opens the games tab and spins it, used after the current game is rerolled */
	const spinGames = async () => {
		if (useSessionStore().isReadOnly) return

		tab.value = 'games'
		result.value = null

		// the groups may not be loaded yet when the wheel was never opened
		await Promise.all([router.push({ name: RouteName.Wheel }), load()])

		gameGroupId.value =
			gameGroups.value.find((g) => g.kind === 'wishlist')?.id ??
			gameGroupId.value

		if (!pool.value.length) {
			useToastStore().show(
				'Список желаемого пуст',
				'Перекручивать не из чего.',
				'danger',
			)
			return
		}

		await sleep(REROLL_START_DELAY_MS)
		await spin()
	}

	/** the user picks the entries, players and copies of the item as for an item use, then what to give when the cost can be paid with different copies */
	const apply = async () => {
		if (useSessionStore().isReadOnly) return

		const applied = result.value
		const toast = useToastStore()
		const login = useSessionStore().login

		if (!applied) return

		const entry = resultEntry.value

		if (
			entry &&
			!resultStartsGame.value &&
			!pickedUse.value &&
			needsUseForm(entry.entries, entry.applyMode ?? 'all')
		) {
			pendingUse.value = {
				wheelCost: resultGroup.value?.cost ?? [],
				resource: {
					kind: 'wheel-ref',
					category: 'changes',
					groupId: applied.source.groupId,
					id: entry.id,
				},
				title: `Применить «${entry.name}»`,
				action: 'Применить',
				text: entry.description ?? '',
				entries: entry.entries ?? [],
				applyMode: entry.applyMode ?? 'all',
				allowActionSkips: entry.allowActionSkips,
				skipMissingRemovals: entry.skipMissingRemovals,
			}
			return
		}

		const cost =
			groups.value.find((g) => g.id === applied.source.groupId)?.cost ?? []

		if (!cost.length) return applySpin(applied)

		const resourcesStore = useResourcesStore()

		try {
			await resourcesStore.loadMine()
		} catch (e) {
			pickedUse.value = undefined
			toast.error(e)
			return
		}

		const mine = resourcesStore.byUser[login]
		// a copy picked for an entry can't pay the cost too
		const choices = paymentChoices(cost, mine, pickedUse.value)
		if (choices.some(isPicked)) {
			pendingChoices.value = choices
			return
		}

		await applySpin(applied, buildPayment(choices, {}))
	}

	const confirmPayment = async (picked: Record<number, number[]>) => {
		const choices = pendingChoices.value
		const applied = result.value

		pendingChoices.value = null

		if (choices && applied)
			await applySpin(applied, buildPayment(choices, picked))
	}

	const cancelPayment = () => {
		pendingChoices.value = null
		pickedUse.value = undefined
	}

	const confirmUse = async (use: ItemUse) => {
		pendingUse.value = undefined
		pickedUse.value = use

		await apply()
	}

	const cancelUse = () => {
		pendingUse.value = undefined
	}

	const applySpin = async (applied: WheelSpinResult, payment?: Payment) => {
		if (useSessionStore().isReadOnly || applying.value) return
		applying.value = true

		const group = resultGroup.value?.name ?? ''
		const entryId = resultEntry.value?.id
		const toast = useToastStore()

		const startsGame = resultStartsGame.value
		const use = pickedUse.value

		pickedUse.value = undefined

		try {
			if (
				!startsGame &&
				applied.result.isManualChange &&
				useManualStore().canAccess &&
				!(await useManualStore().confirmReplacement())
			)
				return

			await api.wheel.apply(applied.source.groupId, { ...use, payment })

			result.value = null

			// Applying can exclude this entry from the next spin.
			const refreshed = loadGroups().catch((e) => toast.error(e))

			// the server keeps the spin after the apply, and a restored one could be applied twice
			await Promise.all([
				refreshed,
				api.wheel.discard(applied.source.groupId).catch((e) => toast.error(e)),
			])

			if (startsGame) {
				if (payment) {
					await useResourcesStore().loadMine()
					useJournalStore().bump()
				}

				await Promise.all([
					useCurrentGameStore().load(),
					useWishlistStore().loadMine(),
					useMembersStore().load(),
				])
			} else {
				await useResourcesStore().loadMine()
				useJournalStore().bump()

				if (applied.result.isManualChange) {
					await useManualStore().startWheel({
						groupId: applied.source.groupId,
						resource:
							entryId == null
								? undefined
								: {
										kind: 'wheel-ref',
										category: 'changes',
										groupId: applied.source.groupId,
										id: entryId,
									},
						name: applied.result.name,
						group,
						description:
							applied.result.description ?? `Эффект из группы «${group}».`,
					})
				}
			}
		} catch (e) {
			toast.error(e)
		} finally {
			applying.value = false
		}
	}

	return {
		tab,
		changeGroups,
		gameGroups,
		group,
		loading,
		spinReason,
		wishlistSpinReason,
		spinning,
		applying,
		availableCount,
		animating,
		format,
		formatReady,
		setFormat,
		displayFormat,
		animationMode,
		animationModeReady,
		setAnimationMode,
		canSkipAnimation,
		chargeEnabled,
		chargeSettingReady,
		setChargeEnabled,
		result,
		shownResult,
		landing,
		pool,
		resultEntry,
		resultStartsGame,
		pendingChoices,
		pendingUse,
		open,
		close,
		setTab,
		setGroup,
		discardResult,
		spin,
		landed,
		spinGames,
		apply,
		confirmPayment,
		cancelPayment,
		confirmUse,
		cancelUse,
	}
})
