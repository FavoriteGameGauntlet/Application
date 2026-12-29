<script lang="ts">
import type { InjectionKey } from 'vue'

type ContainsTarget = (target: Node) => boolean
// A shared preview is mounted at the app root, outside the menu that owns its anchor.
const panelChildren = new WeakMap<Element, Set<ContainsTarget>>()
const childPanels: InjectionKey<Set<ContainsTarget>> = Symbol('childPanels')
</script>
<script setup lang="ts">
import {
	inject,
	nextTick,
	onBeforeUnmount,
	provide,
	ref,
	useTemplateRef,
	watch,
} from 'vue'

type Props = {
	open: boolean
	/** the element the panel hangs from; clicks on it are not "outside" */
	anchor: HTMLElement | null
	/** the panel is at least as wide as the anchor and at least this wide */
	minWidth?: number
	/** `floating` is the dark surface of menus */
	surface?: 'card' | 'floating' | 'profile'
	/** Place a fixed-width preview beside this visible part of the anchor. */
	beside?: () => DOMRect
	/** Avoid opening a preview under the pointer in a wide control. */
	pointerX?: number
	/** Pointer events pass through a passive hint. */
	passive?: boolean
}

const {
	open,
	anchor,
	minWidth = 0,
	surface = 'card',
	beside,
	pointerX,
} = defineProps<Props>()

const emit = defineEmits<{ close: [] }>()

const panel = useTemplateRef<HTMLElement>('panel')
const parentPanels = inject(childPanels, null)
let siblings = parentPanels
const children = new Set<ContainsTarget>()
provide(childPanels, children)

const style = ref<Record<string, string>>({})

const GAP = 4
const SIDE_GAP = 12
const EDGE = 8
/** below this much room under the anchor the panel opens upwards */
const ROOM = 220

/**
 * The interface scale is a CSS zoom of the root, and `getBoundingClientRect` may answer in
 * screen pixels while `left` and `top` of the panel are layout units. The body fills the
 * window, so its rectangle against its own size gives that ratio and the window in layout units.
 */
function place() {
	if (!anchor) return

	const { body } = document
	const scale = body.getBoundingClientRect().width / body.offsetWidth || 1
	const viewWidth = body.offsetWidth
	const viewHeight = body.offsetHeight

	const screenRect = beside?.() ?? anchor.getBoundingClientRect()
	const rect = {
		left: screenRect.left / scale,
		top: screenRect.top / scale,
		bottom: screenRect.bottom / scale,
		width: screenRect.width / scale,
	}

	if (beside) {
		const height = panel.value?.offsetHeight ?? 0
		const width = Math.min(minWidth, viewWidth - 2 * EDGE)
		const left = rect.left - SIDE_GAP - width
		const right = rect.left + rect.width + SIDE_GAP
		const x = pointerX === undefined ? undefined : pointerX / scale
		const clear = (start: number) =>
			x === undefined || x < start - GAP || x > start + width + GAP
		const fitsLeft = left >= EDGE && clear(left)
		const fitsRight = right + width <= viewWidth - EDGE && clear(right)
		const onLeft =
			fitsLeft && (!fitsRight || rect.left + rect.width / 2 > viewWidth / 2)
		const sideLeft = onLeft ? left : right
		if (!fitsLeft && !fitsRight) {
			const control = anchor.getBoundingClientRect()
			const top = control.top / scale
			const bottom = control.bottom / scale
			const above = top - EDGE - GAP
			const below = viewHeight - bottom - EDGE - GAP
			const room = Math.max(above, below)
			if (room >= 100) {
				style.value = {
					left: `${Math.max(EDGE, Math.min(rect.left + (rect.width - width) / 2, viewWidth - EDGE - width))}px`,
					...(below >= above
						? { top: `${bottom + GAP}px` }
						: { bottom: `${viewHeight - top + GAP}px` }),
					width: `${width}px`,
					maxHeight: `${Math.min(room, 570)}px`,
				}
				return
			}
		}
		const top = (rect.top + rect.bottom - height) / 2

		style.value = {
			left: `${Math.max(EDGE, Math.min(sideLeft, viewWidth - EDGE - width))}px`,
			top: `${Math.max(EDGE, Math.min(top, viewHeight - EDGE - height))}px`,
			width: `${width}px`,
			maxHeight: `${Math.min(viewHeight - 2 * EDGE, 570)}px`,
		}

		return
	}

	const width = Math.max(rect.width, minWidth)
	const left = Math.max(EDGE, Math.min(rect.left, viewWidth - EDGE - width))
	const below = viewHeight - rect.bottom - GAP - EDGE
	const above = rect.top - GAP - EDGE

	style.value =
		below >= ROOM || below >= above
			? {
					left: `${left}px`,
					top: `${rect.bottom + GAP}px`,
					width: `${width}px`,
					maxHeight: `${below}px`,
				}
			: {
					left: `${left}px`,
					bottom: `${viewHeight - rect.top + GAP}px`,
					width: `${width}px`,
					maxHeight: `${above}px`,
				}
}

// Teleported child panels are outside this panel's DOM subtree.
function contains(target: Node): boolean {
	if (panel.value?.contains(target) || anchor?.contains(target)) return true
	for (const child of children) if (child(target)) return true
	return false
}

function onPointerDown(event: PointerEvent) {
	if (!contains(event.target as Node)) emit('close')
}

/** Escape closes the panel only, not the dialog under it, so it is caught first */
function onKeydown(event: KeyboardEvent) {
	if (event.key !== 'Escape' || children.size || event.isComposing) return

	event.stopPropagation()
	if (beside && panel.value?.contains(document.activeElement))
		anchor?.focus({ preventScroll: true })
	emit('close')
	if (!beside && (siblings || anchor?.matches('button'))) anchor?.focus()
}

function onScroll(event: Event) {
	if (panel.value?.contains(event.target as Node)) return
	if (beside) {
		if (event.target instanceof Node && event.target.contains(anchor))
			emit('close')
		return
	}

	place()
}

/** the arrows walk over the focusable rows: a search field and the options */
function onPanelKeydown(event: KeyboardEvent) {
	if (beside) return
	// Enter belongs to the panel: a dialog under it would take it as "submit"
	if (event.key === 'Enter') event.stopPropagation()

	if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return

	const items = [
		...(panel.value?.querySelectorAll(
			'input:enabled, button:enabled, [role="button"][tabindex="0"]',
		) ?? []),
	]
	const index = items.indexOf(document.activeElement as Element)
	const next = index + (event.key === 'ArrowDown' ? 1 : -1)

	event.preventDefault()
	;(
		items[Math.max(0, Math.min(items.length - 1, next))] as HTMLElement
	)?.focus()
}

function listen() {
	const parent = anchor?.closest('.ui-popover')
	siblings = parentPanels ?? (parent && panelChildren.get(parent)) ?? null
	siblings?.add(contains)
	document.addEventListener('pointerdown', onPointerDown, true)
	document.addEventListener('keydown', onKeydown, true)
	addEventListener('resize', place)
	addEventListener('scroll', onScroll, true)
}

function unlisten() {
	siblings?.delete(contains)
	document.removeEventListener('pointerdown', onPointerDown, true)
	document.removeEventListener('keydown', onKeydown, true)
	removeEventListener('resize', place)
	removeEventListener('scroll', onScroll, true)
}

watch(
	[() => open, () => (beside ? anchor : null), () => minWidth],
	async ([isOpen]) => {
		unlisten()
		if (!isOpen) return

		place()
		listen()
		await nextTick()
		if (panel.value) panelChildren.set(panel.value, children)
		place()
	},
	{ immediate: true },
)

onBeforeUnmount(unlisten)
</script>

<template>
	<Teleport to="body">
		<div
			v-if="open"
			ref="panel"
			class="ui-popover"
			:class="[
				`ui-popover--${surface}`,
				{
					'ui-popover--passive': passive,
					'ui-popover--side': beside,
				},
			]"
			:style
			@keydown="onPanelKeydown"
		>
			<slot />
		</div>
	</Teleport>
</template>

<style scoped>
/* above the dialog overlay (100) */
.ui-popover {
	position: fixed;
	z-index: 110;
	display: flex;
	flex-direction: column;
	padding: 6px;
	overflow-y: auto;
	background: var(--surface-card);
	border: var(--border-width) solid var(--border-default);
	border-radius: var(--radius-md);
	box-shadow: var(--shadow-3);
}

.ui-popover--passive {
	pointer-events: none;
}

.ui-popover--side {
	z-index: 111;
	padding: 0;
	border-width: 1px;
	border-radius: var(--radius-lg);
	overflow: hidden;
}

.ui-popover--profile {
	border-radius: 16px;
	border-color: var(--navy-200);
	box-shadow:
		0 8px 24px #1b174012,
		0 2px 6px #1b174008;
}

.ui-popover--floating {
	background: var(--surface-floating);
	border-color: var(--border-floating);
}
</style>
