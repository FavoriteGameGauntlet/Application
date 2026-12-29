import { useMembersStore } from '../stores/membersStore'
import {
	computed,
	inject,
	onBeforeUnmount,
	provide,
	shallowRef,
	ref,
	useId,
	type InjectionKey,
	type VNode,
	watch,
} from 'vue'
import { api } from '../api-facade/api'
import type {
	Member,
	EffectEndProgress,
	JournalEntry,
	JournalSource,
	ResourceRef,
	WheelCatalogGroup,
} from '../api-facade/contracts'
import {
	entryKey,
	heldEffectEntry,
	type CatalogCardView,
	type CatalogCardEntry,
	type CatalogView,
	wheelEntry,
} from '../components/catalogTable'
import { useResourcesStore } from '../stores/resourcesStore'
import { useSessionStore } from '../stores/sessionStore'
import { useToastStore } from '../stores/toastStore'
import { historyResourceKind } from '../utils/historyEvent'

type Resource = Pick<ResourceRef, 'kind' | 'id'>
type WheelRef = {
	kind: 'wheel-ref'
	category: WheelCatalogGroup['kind']
	groupId?: number
	id?: number
}
export type CardSource =
	| Resource
	| { kind: 'player'; login: string }
	| { kind: 'held-effect'; login: string; copyId: number }
	| { kind: 'catalog'; view: CatalogCardView; entry: CatalogCardEntry }
	| { kind: 'group'; group: WheelCatalogGroup }
	| {
			kind: 'wishlist'
			name: string
			count: number
			cost: WheelCatalogGroup['cost']
	  }
	| WheelRef

export type CardContent =
	| { member: Member }
	| {
			view: CatalogCardView
			entry: CatalogCardEntry
			groupOnly?: boolean
			wishlist?: Extract<CardSource, { kind: 'wishlist' }>
			user?: string
			progress?: EffectEndProgress[]
	  }

type Disclosure = { expanded: boolean; toggle: () => void }
type Target = {
	resource: CardSource
	anchor: HTMLElement
	owner: HTMLElement
	pointerX?: number
	focus: boolean
	key: string
}

const resourceViews = {
	points: 'points',
	item: 'items',
	perk: 'perks',
	effect: 'effects',
} as const satisfies Record<ResourceRef['kind'], CatalogView>

export function historyCard(
	event: JournalEntry | JournalSource,
): CardSource | undefined {
	const id = 'createdDate' in event ? event.subjectId : event.id
	if (id == null) return
	const kind = historyResourceKind(event.eventKind)
	if (kind) return { kind, id }
	if (event.eventKind === 'wheel_row_applied')
		return {
			kind: 'wheel-ref',
			category: 'changes',
			id,
			groupId: 'wheelGroupId' in event ? event.wheelGroupId : undefined,
		}
}

function sourceKey(source: CardSource) {
	switch (source.kind) {
		case 'player':
			return 'player-' + source.login
		case 'held-effect':
			return 'held-' + source.login + '-' + source.copyId
		case 'wishlist':
			return 'wishlist'
		case 'catalog':
			return source.view + entryKey(source.entry)
		case 'group':
			return 'group-' + source.group.id
		case 'wheel-ref':
			return [source.category, source.groupId, source.id].join('-')
		default:
			return source.kind + source.id
	}
}

function groupDetails(group: WheelCatalogGroup) {
	return {
		view: 'wheel' as const,
		entry: {
			id: group.id,
			name: group.name,
			description: '',
			deleted: false,
			group,
		},
		groupOnly: true,
	}
}

function indexWheel(groups: WheelCatalogGroup[]) {
	const records = new Map<
		string,
		WheelCatalogGroup | ReturnType<typeof wheelEntry>
	>()
	for (const group of groups) {
		const groupRef: WheelRef = {
			kind: 'wheel-ref',
			category: group.kind,
			groupId: group.id,
		}
		records.set(sourceKey(groupRef), group)
		for (const entry of group.entries) {
			const row = wheelEntry(group, entry)
			records.set(sourceKey({ ...groupRef, id: entry.id }), row)
			// A journal source may omit the group. Match the first such entry as before.
			const key = sourceKey({ ...groupRef, groupId: undefined, id: entry.id })
			if (!records.has(key)) records.set(key, row)
		}
	}
	return records
}

const controller: InjectionKey<ReturnType<typeof createController>> =
	Symbol('resourceCard')
export const useResourceCard = () => inject(controller)!
export type CardTrigger = ReturnType<
	ReturnType<typeof useResourceCard>['trigger']
>

/** One target across screens, dialogs and teleported menus. */
export function provideResourceCard(admin: () => boolean) {
	const value = createController(admin)
	provide(controller, value)
	return value
}

function createController(admin: () => boolean) {
	const resourcesStore = useResourcesStore()
	const session = useSessionStore()
	const members = useMembersStore()
	const player = (login: string) =>
		session.season?.access.canRead ? members.byLogin.get(login) : undefined
	const id = useId()
	const target = shallowRef<Target>()
	let pointed: Target | undefined
	let timer: ReturnType<typeof setTimeout> | undefined
	const keep = () => clearTimeout(timer)
	// The popover closes during scroll capture, before the list can schedule a new preview.
	function hide() {
		keep()
		target.value = undefined
	}
	function close() {
		hide()
		pointed = undefined
	}
	function leave() {
		keep()
		timer = setTimeout(close, 300)
	}
	onBeforeUnmount(close)

	// A wheel history row can already be excluded from the player's next spin.
	const wheels = ref<
		Partial<Record<WheelRef['category'], ReturnType<typeof indexWheel>>>
	>({})
	const loading = new Set<WheelRef['category']>()
	function reset() {
		close()
		wheels.value = {}
		loading.clear()
	}
	watch([() => session.season?.id, () => session.login], reset)
	async function loadWheel(category: WheelRef['category']) {
		const cache = wheels.value
		if (cache[category] || loading.has(category)) return
		loading.add(category)
		try {
			const groups = await api.wheel.catalog(category)
			if (cache === wheels.value) cache[category] = indexWheel(groups)
		} catch (error) {
			if (cache === wheels.value) useToastStore().error(error)
		} finally {
			if (cache === wheels.value) loading.delete(category)
		}
	}

	watch(target, (current) => {
		const source = current?.resource
		if (!source) return
		if (source.kind === 'wheel-ref') void loadWheel(source.category)
		else if ('id' in source)
			resourcesStore.ensureCatalogEntry(resourceViews[source.kind], source.id)
	})

	function details(source: CardSource): CardContent | undefined {
		switch (source.kind) {
			case 'player': {
				const member = player(source.login)
				if (member) return { member }
				return
			}
			case 'wishlist':
				return {
					view: 'wheel' as const,
					entry: { id: 0, name: source.name, description: '', deleted: false },
					wishlist: source,
				}
			case 'catalog':
				return { view: source.view, entry: source.entry }
			case 'held-effect': {
				const effect = resourcesStore.byUser[source.login]?.effects.find(
					(copy) => copy.id === source.copyId,
				)
				if (!effect) return
				return {
					view: 'effects' as const,
					entry: heldEffectEntry(effect),
					user: source.login,
					progress: effect.progress,
				}
			}
			case 'group':
				return groupDetails(source.group)
			case 'wheel-ref': {
				const record = wheels.value[source.category]?.get(sourceKey(source))
				if (!record) return
				return 'group' in record
					? { view: 'wheel' as const, entry: record }
					: groupDetails(record)
			}
			default: {
				const view = resourceViews[source.kind]
				const entry = resourcesStore.catalogEntryOf(
					view,
					source.id,
					admin() && session.isAdmin,
				)
				if (entry)
					return { view: entry.isShared ? ('shared' as const) : view, entry }
			}
		}
	}

	const card = computed(() => {
		if (!target.value) return
		const { resource, ...source } = target.value
		const content = details(resource)
		if (!content) return
		return {
			id,
			...source,
			content,
			onKeep: keep,
			onLeave: leave,
			onClose: hide,
		}
	})

	// The same entry can appear several times. Mark only the element whose preview is visible.
	watch(
		() => card.value && target.value?.owner,
		(owner, _, onCleanup) => {
			if (!owner) return
			owner.setAttribute('data-card-open', '')
			onCleanup(() => owner.removeAttribute('data-card-open'))
		},
	)

	function scrollList(event: Event) {
		const row = pointed
		if (row && (event.currentTarget as HTMLElement).contains(row.owner)) {
			hide()
			timer = setTimeout(() => {
				if (row.anchor.isConnected && row.anchor.matches(':hover'))
					target.value = row
			}, 260)
		}
	}

	function detach(node: VNode) {
		if (node.el === pointed?.owner) pointed = undefined
		if (node.el === target.value?.owner) close()
	}

	// Evaluate availability for a whole list without scanning the catalogue per row.
	const idsOf = (entries?: { id: number }[]) =>
		entries && new Set(entries.map((entry) => entry.id))
	const listed = computed(() => ({
		points:
			admin() && session.isAdmin
				? idsOf(resourcesStore.pointTypes)
				: resourcesStore.visiblePointIds,
		item: idsOf(resourcesStore.catalogEntries.items),
		perk: idsOf(resourcesStore.catalogEntries.perks),
		effect: idsOf(resourcesStore.catalogEntries.effects),
	}))

	// A referenced catalogue stays lazy until the first preview.
	function hasPreview(source: CardSource) {
		if (source.kind === 'player') return !!player(source.login)
		if (source.kind === 'wheel-ref') {
			const index = wheels.value[source.category]
			return !index || index.has(sourceKey(source))
		}
		if ('id' in source) return listed.value[source.kind]?.has(source.id) ?? true
		return true
	}

	// A wide row may open under the pointer. Track it until the preview appears, then stay put.
	function trackPointer(event: MouseEvent) {
		if (
			pointed &&
			pointed.owner === event.currentTarget &&
			card.value?.owner !== pointed.owner
		)
			pointed.pointerX = event.clientX
	}

	function bindings(
		resource: CardSource,
		key: string,
		control: boolean,
		disclosure?: Disclosure,
	) {
		function show(event: Event, focus = false) {
			keep()
			const owner = event.currentTarget as HTMLElement
			const anchor =
				focus && event.target instanceof HTMLElement ? event.target : owner
			const pointerX = event instanceof MouseEvent ? event.clientX : undefined
			target.value = { resource, anchor, owner, pointerX, focus, key }
		}
		return {
			'data-card-source': hasPreview(resource) || undefined,
			onMouseenter(event: MouseEvent) {
				keep()
				const anchor = event.currentTarget as HTMLElement
				pointed = {
					resource,
					anchor,
					owner: anchor,
					pointerX: event.clientX,
					focus: false,
					key,
				}
				timer = setTimeout(
					() => {
						if (anchor.isConnected && pointed?.anchor === anchor)
							target.value = pointed
					},
					target.value ? 105 : 205,
				)
			},
			onMousemove: trackPointer,
			onMouseleave() {
				pointed = undefined
				leave()
			},
			onFocusin(event: FocusEvent) {
				if ((event.target as HTMLElement).matches(':focus-visible')) show(event)
			},
			onFocusout: leave,
			onClick(event: MouseEvent) {
				close()
				if (disclosure) disclosure.toggle()
				else if (!control) show(event)
			},
			onKeydown(event: KeyboardEvent) {
				// Selection, expansion and form submission stay with the control.
				const enterCard =
					control || disclosure
						? event.key === 'ArrowLeft'
						: event.key === 'Enter' || event.key === ' '
				if (!enterCard || event.target instanceof HTMLInputElement) return
				event.preventDefault()
				event.stopPropagation()
				show(event, true)
			},
			onVnodeBeforeUnmount: detach,
			onVnodeUpdated(node: VNode) {
				if (node.el === pointed?.owner && pointed?.key !== key)
					pointed = undefined
				if (node.el === target.value?.owner && target.value?.key !== key)
					close()
			},
		}
	}

	/** Existing controls retain their clicks, roles and tab order. */
	function preview(resource?: CardSource) {
		if (!resource || (resource.kind === 'player' && !hasPreview(resource)))
			return { onVnodeUpdated: detach }
		return bindings(resource, sourceKey(resource), true)
	}

	/** Keep keyboard focus on the row, but only preview its inline label on hover. */
	function previewLabel(resource?: CardSource) {
		const handlers = preview(resource)
		if (!('onMouseenter' in handlers)) return handlers
		const { onMouseenter, onMouseleave, ...control } = handlers
		const overLabel = (event: MouseEvent) =>
			event.target instanceof Element &&
			event.target.matches('[data-card-label]') &&
			event.target.closest('[data-card-source]') === event.currentTarget
		return {
			...control,
			onMouseover(event: MouseEvent) {
				if (overLabel(event)) onMouseenter(event)
			},
			onMouseout(event: MouseEvent) {
				if (overLabel(event)) onMouseleave()
			},
		}
	}

	function previewPlayer(login?: string | null) {
		return preview(login ? { kind: 'player', login } : undefined)
	}
	function trigger(
		row?: CardSource & { disclosure?: Disclosure },
		rowId?: string,
	) {
		if (!row || (row.kind === 'player' && !hasPreview(row)))
			return { onVnodeUpdated: detach }
		const { disclosure } = row
		const key = sourceKey(row) + (rowId === undefined ? '' : '-' + rowId)
		const cardOpen = rowId !== undefined && card.value?.key === key
		return {
			...bindings(row, key, false, disclosure),
			tabindex: 0,
			role: rowId === undefined ? 'button' : undefined,
			'aria-expanded':
				disclosure?.expanded ?? (rowId === undefined ? undefined : cardOpen),
			'aria-controls': cardOpen && !disclosure ? id : undefined,
			'aria-describedby': cardOpen && disclosure ? id : undefined,
			'aria-keyshortcuts': disclosure ? 'ArrowLeft' : undefined,
		}
	}
	return {
		card,
		trigger,
		preview,
		previewLabel,
		previewPlayer,
		hasPreview,
		close,
		reset,
		scrollList,
	}
}
