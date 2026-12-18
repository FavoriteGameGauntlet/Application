import { nextTick, type ObjectDirective } from 'vue'

export type ScrollPosition = { top: number; left: number }

const waiting = new WeakMap<HTMLElement, MutationObserver>()
export function cancelRestore(el: HTMLElement) {
	waiting.get(el)?.disconnect()
	waiting.delete(el)
}

/** The list may mount with a loading row and grow over several requests. */
export const vScrollPosition: ObjectDirective<
	HTMLElement,
	ScrollPosition | undefined
> = {
	mounted(el, { value }) {
		if (!value || (!value.top && !value.left)) return
		const stop = () => cancelRestore(el)
		const restore = () => {
			if (!waiting.has(el)) return
			el.scrollTo(value.left, value.top)
			if (
				Math.abs(el.scrollTop - value.top) < 1 &&
				Math.abs(el.scrollLeft - value.left) < 1
			)
				stop()
		}
		const observer = new MutationObserver(restore)
		waiting.set(el, observer)
		observer.observe(el, { childList: true, subtree: true })
		for (const event of ['pointerdown', 'wheel', 'keydown'])
			el.addEventListener(event, stop, { once: true, passive: true })
		// Run after the initial selection has scrolled into view.
		void nextTick(restore)
	},
	beforeUnmount(el, { value }) {
		if (!value) return
		if (!waiting.has(el) || el.scrollHeight > el.clientHeight) {
			value.top = el.scrollTop
			value.left = el.scrollLeft
		}
		cancelRestore(el)
	},
}
