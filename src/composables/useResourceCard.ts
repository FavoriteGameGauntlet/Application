import {
	computed,
	onBeforeUnmount,
	shallowRef,
	useId,
	type VNode,
	watch,
} from 'vue'
import type { ItemEntryRow, ResourceRef } from '../api-facade/contracts'
import {
	entryKey,
	type CatalogView,
	type WheelEntry,
} from '../components/catalogTable'
import { useResourcesStore } from '../stores/resourcesStore'

type Resource = Pick<ResourceRef, 'kind' | 'id'>
export type CardSource = Resource | { kind: 'wheel'; entry: WheelEntry }
type Disclosure = { expanded: boolean; toggle: () => void }
type Target = {
	resource: CardSource
	anchor: HTMLElement
	focus: boolean
	key: string
}

const resourceViews = {
	points: 'points',
	item: 'items',
	perk: 'perks',
	effect: 'effects',
} as const satisfies Record<ResourceRef['kind'], CatalogView>

/** The anchor and the teleported card share the delay while the pointer crosses the gap. */
export const useResourceCard = () => {
	const resourcesStore = useResourcesStore()
	const id = useId()
	const target = shallowRef<Target>()
	let pointed: Target | undefined
	let timer: ReturnType<typeof setTimeout> | undefined
	const keep = () => clearTimeout(timer)
	function close() {
		keep()
		target.value = undefined
	}
	function leave() {
		keep()
		timer = setTimeout(close, 300)
	}
	onBeforeUnmount(close)

	// Retry a missing entry once per opening, even if it is absent from the response.
	watch(target, (current) => {
		if (!current || current.resource.kind === 'wheel') return
		const { kind, id } = current.resource
		resourcesStore.ensureCatalogEntry(resourceViews[kind], id)
	})

	const card = computed(() => {
		if (!target.value) return
		const { resource, anchor, focus, key } = target.value
		const common = {
			id,
			anchor,
			focus,
			key,
			onKeep: keep,
			onLeave: leave,
			onClose: close,
		}
		if (resource.kind === 'wheel')
			return { ...common, view: resource.kind, entry: resource.entry }
		const view = resourceViews[resource.kind]
		const entry = resourcesStore.catalogEntryOf(view, resource.id)
		if (!entry) return
		return {
			...common,
			view: entry.isShared ? ('shared' as const) : view,
			entry,
		}
	})

	function scrollList() {
		close()
		const row = pointed
		if (row)
			timer = setTimeout(() => {
				if (row.anchor.isConnected && row.anchor.matches(':hover'))
					target.value = row
			}, 260)
	}
	function trigger(
		row?: CardSource & { disclosure?: Disclosure },
		rowId?: number,
	) {
		if (!row) return {}
		const { disclosure } = row
		const resource = row.kind === 'wheel' ? row : { kind: row.kind, id: row.id }
		const key =
			resource.kind === 'wheel'
				? 'wheel-' + entryKey(resource.entry)
				: resource.kind + (rowId ?? resource.id)
		const show = (event: Event, focus = false) => {
			keep()
			target.value = {
				resource,
				anchor: event.currentTarget as HTMLElement,
				focus,
				key,
			}
		}
		const cardOpen = rowId !== undefined && card.value?.key === key
		return {
			tabindex: 0,
			role: rowId === undefined ? 'button' : undefined,
			'aria-expanded':
				disclosure?.expanded ?? (rowId === undefined ? undefined : cardOpen),
			'aria-controls': cardOpen && !disclosure ? id : undefined,
			'aria-describedby': cardOpen && disclosure ? id : undefined,
			'aria-keyshortcuts': disclosure ? 'ArrowLeft' : undefined,
			'data-card-open': cardOpen || undefined,
			onMouseenter: (event: MouseEvent) => {
				keep()
				const anchor = event.currentTarget as HTMLElement
				pointed = { resource, anchor, focus: false, key }
				timer = setTimeout(
					() => {
						if (anchor.isConnected) target.value = pointed
					},
					target.value ? 105 : 205,
				)
			},
			onMouseleave: () => {
				pointed = undefined
				leave()
			},
			onFocus: (event: FocusEvent) => {
				if ((event.currentTarget as HTMLElement).matches(':focus-visible'))
					show(event)
			},
			onBlur: leave,
			onClick: (event: MouseEvent) => {
				if (!disclosure) return show(event)
				pointed = undefined
				close()
				disclosure.toggle()
			},
			onKeydown: (event: KeyboardEvent) => {
				// A disclosure button keeps native Enter and Space for its click.
				const enterCard = disclosure
					? event.key === 'ArrowLeft'
					: event.key === 'Enter' || event.key === ' '
				if (!enterCard) return
				event.preventDefault()
				show(event, true)
			},
			onVnodeBeforeUnmount: (node: VNode) => {
				if (node.el === pointed?.anchor) pointed = undefined
				if (node.el === target.value?.anchor) close()
			},
		}
	}

	return { card, trigger, close, scrollList }
}

/** The resource an item entry changes; an action on a picked copy names none. */
export const resourceOfEntry = (row: ItemEntryRow): Resource | undefined => {
	if (row.targetId === undefined) return undefined
	if (row.kind === 'user-item' || row.kind === 'user-item-transfer') {
		return undefined
	}

	return { kind: row.kind, id: row.targetId }
}
