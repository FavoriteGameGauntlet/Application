import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { api } from '../api-facade/api'
import type { JournalEntry, Login, ManualChange } from '../api-facade/contracts'
import type { ResourceCategory } from '../components/UserResourcesPanel.vue'
import { StoreName } from '../enums/storeName'
import { router } from '../router/router'
import { RouteName } from '../router/routeNames'
import { plural } from '../utils/plural'
import { useAuthStore } from './authStore'
import { useJournalStore } from './journalStore'
import { useMembersStore } from './membersStore'
import { useParametersStore } from './parametersStore'
import { useResourcesStore } from './resourcesStore'
import { useSessionStore } from './sessionStore'
import { useToastStore } from './toastStore'

type FixDraft = {
	kind: 'fix'
	entry: JournalEntry
	/** the user whose resources are shown first */
	user: Login
}

type WheelDraft = {
	kind: 'wheel'
	name: string
	group: string
	description: string
}

/** the holder used an item or the ability of a perk, or the end change of an effect was applied; a manual change follows */
type UseDraft = {
	kind: 'use'
	/** the tab of the resources the form goes back to */
	source: 'items' | 'perks' | 'effects'
	name: string
	description: string
}

/** a member changes resources with no reason from the wheel or the journal */
type FreeDraft = {
	kind: 'free'
}

export type ManualRow = {
	id: number
	who: Login
	type: Exclude<ManualChange['kind'], 'item-removal'>
	resId: string
	act: string
	n: string
}

type ManualSource = FixDraft | WheelDraft | UseDraft | FreeDraft

/** Keep incomplete input as text so navigation preserves exactly what was entered. */
export type ManualDraft = ManualSource & {
	rows: ManualRow[]
	panel: {
		open: boolean
		user: Login
		category: ResourceCategory
		query: string
		scrollTop: number
	}
}

export const useManualStore = defineStore(StoreName.Manual, () => {
	const draft = ref<ManualDraft | null>(null)
	const applying = ref(false)
	const replacing = ref(false)
	let replacementAnswer: ((accepted: boolean) => void) | undefined
	const canAccess = computed(
		() =>
			!useSessionStore().isReadOnly &&
			(useSessionStore().isAdmin ||
				useParametersStore().parameters.some(
					(p) => p.code === 'GrantsAdminOnly' && p.value === 'false',
				)),
	)

	const resolveReplacement = (accepted: boolean) => {
		const answer = replacementAnswer
		replacementAnswer = undefined
		replacing.value = false
		answer?.(accepted)
	}

	const hasChanges = computed(() => {
		const current = draft.value
		return !!current && (current.kind !== 'free' || current.rows.length > 0)
	})

	const confirmReplacement = () => {
		if (replacing.value) return Promise.resolve(false)
		if (!hasChanges.value) return Promise.resolve(true)

		replacing.value = true
		return new Promise<boolean>((resolve) => {
			replacementAnswer = resolve
		})
	}

	let nextRowId = 0
	const newRow = (who: Login): ManualRow => ({
		id: ++nextRowId,
		who,
		type: 'points',
		resId: '',
		act: 'plus',
		n: '1',
	})

	const setDraft = (source: ManualSource, rows?: ManualRow[]) => {
		const user = source.kind === 'fix' ? source.user : useSessionStore().login
		draft.value = {
			...source,
			rows: rows ?? (source.kind === 'fix' ? [] : [newRow(user)]),
			panel: { open: false, user, category: 'items', query: '', scrollTop: 0 },
		}
	}

	const canClear = computed(() => {
		const panel = draft.value?.panel
		if (!panel || applying.value || replacing.value) return false
		return (
			hasChanges.value ||
			panel.open ||
			panel.user !== useSessionStore().login ||
			panel.category !== 'items' ||
			panel.query !== '' ||
			panel.scrollTop !== 0
		)
	})

	const clear = () => {
		if (canClear.value) setDraft({ kind: 'free' }, [])
	}

	watch(
		[() => useSessionStore().season?.id, () => useAuthStore().login],
		() => {
			draft.value = null
			resolveReplacement(false)
		},
		{ flush: 'sync' },
	)

	const startFix = async (entry: JournalEntry) => {
		if (!canAccess.value) return
		if (draft.value?.kind === 'fix' && draft.value.entry.id === entry.id) {
			await router.push({ name: RouteName.Manual })
			return
		}
		if (!(await confirmReplacement()) || !canAccess.value) return

		const logins = useMembersStore().users.map((p) => p.login)
		const actor = logins.includes(entry.actorLogin)
			? entry.actorLogin
			: undefined
		const affected =
			entry.affectedLogin && logins.includes(entry.affectedLogin)
				? entry.affectedLogin
				: undefined

		setDraft({
			kind: 'fix',
			entry,
			user: actor ?? affected ?? useSessionStore().login,
		})

		await router.push({ name: RouteName.Manual })
	}

	const startWheel = async (spin: Omit<WheelDraft, 'kind'>) => {
		if (!canAccess.value) return

		setDraft({ kind: 'wheel', ...spin })

		await router.push({ name: RouteName.Manual })
	}

	const startUse = async (use: Omit<UseDraft, 'kind'>) => {
		if (!canAccess.value) return

		setDraft({ kind: 'use', ...use })

		await router.push({ name: RouteName.Manual })
	}

	const startFree = async () => {
		if (!canAccess.value) return

		if (!draft.value) setDraft({ kind: 'free' })

		await router.push({ name: RouteName.Manual })
	}

	/** goes back to where the form was opened from */
	const close = async (discard = true) => {
		const current = draft.value

		if (discard) draft.value = null

		switch (current?.kind) {
			case 'fix':
				await router.push({
					name: RouteName.History,
				})
				break
			case 'use':
				await router.push({
					name: RouteName.Resources,
					params: { tab: current.source },
				})
				break
			case 'free':
				await router.push({ name: RouteName.Home })
				break
			default:
				await router.push({ name: RouteName.Wheel })
		}
	}

	const apply = async (changes: ManualChange[]) => {
		const current = draft.value
		const toast = useToastStore()

		if (!current || !canAccess.value || applying.value) return

		applying.value = true
		try {
			await api.manual.apply({
				changes,
				...(current.kind === 'fix' && { correctsEntryId: current.entry.id }),
			})
		} catch (e) {
			toast.error(e)
			return
		} finally {
			applying.value = false
		}

		useJournalStore().bump()
		if (draft.value !== current) return

		draft.value = { kind: 'free', rows: [], panel: current.panel }

		toast.show(
			current.kind === 'fix' ? 'Исправление записано' : 'Применено',
			`${changes.length} ${plural(changes.length, ['изменение', 'изменения', 'изменений'])} в записи журнала.`,
		)

		try {
			const resources = useResourcesStore()
			const logins = new Set(
				changes.flatMap((change) => ('user' in change ? [change.user] : [])),
			)
			// The visible inventory reloads its player on the journal revision.
			if (
				current.panel.open &&
				router.currentRoute.value.name === RouteName.Manual
			) {
				logins.delete(current.panel.user)
			}
			const refresh = [...logins].map((login) => resources.loadUser(login))
			if (changes.some((change) => change.kind === 'shared-points')) {
				refresh.push(resources.loadSharedPoints())
			}
			await Promise.all(refresh)
		} catch (e) {
			toast.error(e)
		}
	}

	return {
		draft,
		applying,
		canAccess,
		canClear,
		clear,
		replacing,
		confirmReplacement,
		resolveReplacement,
		newRow,
		startFix,
		startWheel,
		startUse,
		startFree,
		close,
		apply,
	}
})
