import type { CardSource } from '../composables/useResourceCard'
import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { api } from '../api-facade/api'
import type {
	ResourceActionRow,
	JournalEntry,
	Login,
	ManualChange,
} from '../api-facade/contracts'
import { StoreName } from '../enums/storeName'
import { router } from '../router/router'
import { RouteName } from '../router/routeNames'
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
	expanded: boolean
	/** the initial recipient of the correction */
	user: Login
}

type WheelDraft = {
	kind: 'wheel'
	groupId: number
	resource?: CardSource
	name: string
	group: string
	description: string
}

/** A manual change follows a resource use, effect end or exchange. */
type UseDraft = {
	kind: 'use'
	resource?: CardSource
	/** the tab of the resources the form goes back to */
	source: 'items' | 'perks' | 'effects' | 'exchanges'
	entries?: ResourceActionRow[]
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
	comment: string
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

	const session = useSessionStore()
	const canCorrect = computed(() => session.isAdmin && !session.isReadOnly)
	const canEdit = computed(() =>
		draft.value?.kind === 'fix' ? canCorrect.value : canAccess.value,
	)

	const resolveReplacement = (accepted: boolean) => {
		const answer = replacementAnswer
		replacementAnswer = undefined
		replacing.value = false
		answer?.(accepted)
	}

	const hasChanges = computed(() => {
		const current = draft.value
		return (
			!!current &&
			(current.kind !== 'free' ||
				current.rows.length > 0 ||
				current.comment.trim() !== '')
		)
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
	const newRow = (current: ManualDraft): ManualRow => ({
		id: ++nextRowId,
		who:
			current.rows.at(-1)?.who ??
			(current.kind === 'fix' ? current.user : useSessionStore().login),
		type: 'points',
		resId: '',
		act: 'plus',
		n: '1',
	})

	const setDraft = (source: ManualSource) => {
		draft.value = { ...source, rows: [], comment: '' }
	}

	const canClear = computed(
		() => hasChanges.value && !applying.value && !replacing.value,
	)

	const clear = () => {
		if (canClear.value) setDraft({ kind: 'free' })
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
		if (!canCorrect.value) return
		if (draft.value?.kind === 'fix' && draft.value.entry.id === entry.id) {
			await router.push({ name: RouteName.Manual })
			return
		}
		if (!(await confirmReplacement()) || !canCorrect.value) return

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
			expanded: false,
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

		if (!draft.value || !canEdit.value) setDraft({ kind: 'free' })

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
				await router.push(
					current.source === 'exchanges'
						? { name: RouteName.Exchanges }
						: {
								name: RouteName.Resources,
								params: { tab: current.source },
							},
				)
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

		if (!current || !canEdit.value || applying.value) return

		applying.value = true
		try {
			const comment = current.comment.trim() || undefined
			if (current.kind === 'fix')
				await api.manual.correct(current.entry.id, changes, comment)
			else await api.manual.apply(changes, comment)
		} catch (e) {
			toast.error(e)
			return
		} finally {
			applying.value = false
		}

		useJournalStore().bump()
		if (draft.value !== current) return

		setDraft({ kind: 'free' })

		try {
			const resources = useResourcesStore()
			const logins = new Set(
				changes.flatMap((change) => ('user' in change ? [change.user] : [])),
			)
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
		canCorrect,
		canEdit,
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
