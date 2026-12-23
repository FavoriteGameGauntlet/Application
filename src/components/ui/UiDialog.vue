<script lang="ts">
import type { InjectionKey } from 'vue'

export const inDialog: InjectionKey<boolean> = Symbol('inDialog')
</script>

<script setup lang="ts">
import {
	useResourceCard,
	type CardSource,
} from '../../composables/useResourceCard'
import {
	computed,
	onBeforeUnmount,
	provide,
	useTemplateRef,
	watch,
	watchPostEffect,
} from 'vue'

import {
	vScrollPosition,
	type ScrollPosition,
} from '../../composables/useScrollPosition'
import UiIconButton from './UiIconButton.vue'
import {
	locationTitle,
	type InterfaceLocation,
} from '../../interface/locations'

const { trigger } = useResourceCard()

type Props = {
	inline?: boolean
	focusDialog?: boolean
	responsive?: boolean
	position?: ScrollPosition
	location: InterfaceLocation
	open?: boolean
	title?: string
	closeLabel?: string
	titleResource?: CardSource
	/** one line under the title; facts of different kinds go in an array, a line each */
	subtitle?: string | string[]
	/** the title is a name that keeps its case, not a heading in capitals */
	plainTitle?: boolean
	width?: number
	layout?: 'split'
	/** the dialog is a form: the footer buttons submit it, and so does Enter */
	asForm?: boolean
	/** A confirmation or preview has focus. */
	suspended?: boolean
}

const {
	inline,
	focusDialog,
	open = true,
	width = 480,
	layout,
	suspended,
	asForm,
	subtitle,
} = defineProps<Props>()

provide(inDialog, true)

const subtitleLines = computed(() =>
	(typeof subtitle === 'string' ? [subtitle] : (subtitle ?? [])).filter(
		Boolean,
	),
)

const emit = defineEmits<{ close: []; submit: [] }>()

const dialog = useTemplateRef<HTMLElement>('dialog')
defineExpose({
	scrollToStart: () =>
		dialog.value?.querySelector('.ui-dialog__body')?.scrollTo(0, 0),
})

watchPostEffect(() => {
	if (layout === 'split' || focusDialog)
		dialog.value?.focus({ preventScroll: true })
})

function keepFocus(event: KeyboardEvent) {
	const root = dialog.value
	if (!root) return

	const stops = Array.from(
		root.querySelectorAll<HTMLElement>(
			'a[href], button, input, select, textarea, [tabindex]',
		),
	).filter(
		(node) =>
			node.tabIndex >= 0 &&
			!node.matches(':disabled') &&
			node.getClientRects().length > 0,
	)
	const first = stops[0]
	const last = stops.at(-1)
	const active = document.activeElement
	const atEdge = event.shiftKey
		? active === first || active === root
		: active === last
	const next = event.shiftKey ? last : first
	if (next && (atEdge || !root.contains(active))) {
		event.preventDefault()
		next.focus()
	}
}

/** Enter keeps its own meaning on a button, a link and in a textarea of the dialog */
function keepsEnter(target: EventTarget | null) {
	return (
		target instanceof Element &&
		!!dialog.value?.contains(target) &&
		!!target.closest('button, a, textarea')
	)
}

function onKeydown(event: KeyboardEvent) {
	if (suspended || event.defaultPrevented) return
	if (event.key === 'Escape') {
		emit('close')
	} else if (event.key === 'Tab' && (layout === 'split' || focusDialog)) {
		keepFocus(event)
	} else if (
		event.key === 'Enter' &&
		asForm &&
		!event.isComposing &&
		!keepsEnter(event.target)
	) {
		// a focused field would submit the form itself, but right after opening the
		// focus is still on the button that opened the dialog
		event.preventDefault()
		emit('submit')
	}
}

watch(
	() => open,
	(isOpen) => {
		if (isOpen && !inline) window.addEventListener('keydown', onKeydown)
		else window.removeEventListener('keydown', onKeydown)
	},
	{ immediate: true },
)

onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
	<Teleport to="body" :disabled="inline">
		<div
			v-if="open"
			:class="{
				'inline-host': inline,
				'ui-dialog-overlay--responsive': responsive && !inline,
				'ui-dialog-overlay': !inline,
				'ui-dialog-overlay--split': layout === 'split',
			}"
		>
			<component
				:is="asForm ? 'form' : 'div'"
				ref="dialog"
				class="ui-dialog"
				:class="{
					'ui-dialog--split': layout === 'split',
					'ui-dialog--focused': focusDialog,
					'ui-dialog--responsive': responsive,
				}"
				:role="inline ? undefined : 'dialog'"
				:aria-modal="inline ? undefined : true"
				:inert="suspended"
				:aria-label="location.label"
				:tabindex="layout === 'split' || focusDialog ? -1 : undefined"
				:style="inline ? undefined : { width: `${width}px` }"
				@submit.prevent="emit('submit')"
			>
				<div
					class="ui-dialog__head"
					:class="{ 'ui-dialog__head--page': $slots.header }"
				>
					<slot name="header">
						<slot name="lead" />
						<div
							class="ui-dialog__titles"
							:class="{ 'ui-dialog__titles--lead': $slots.lead }"
						>
							<div class="ui-dialog__title-row">
								<div
									class="ui-dialog__title"
									v-bind="trigger(titleResource)"
									:class="{ 'ui-dialog__title--plain': plainTitle }"
								>
									{{ title ?? locationTitle(location) }}
								</div>
								<slot name="actions" />
							</div>
							<div
								v-for="(line, i) in subtitleLines"
								:key="i"
								class="ui-dialog__subtitle"
							>
								{{ line }}
							</div>
							<div v-if="$slots.subtitle" class="ui-dialog__subtitle">
								<slot name="subtitle" />
							</div>
							<slot name="title-after" />
						</div>
					</slot>
					<UiIconButton
						v-if="!inline"
						type="button"
						icon="x"
						:label="closeLabel ?? 'Закрыть'"
						size="sm"
						@click="emit('close')"
					/>
				</div>
				<!-- outside the scrolling body, so the tabs stay under the title -->
				<div v-if="$slots.tabs" class="ui-dialog__tabs">
					<slot name="tabs" />
				</div>
				<div class="ui-dialog__body" v-scroll-position="position">
					<slot />
				</div>
				<!-- outside the scrolling body, so the actions stay in reach -->
				<div v-if="$slots.footer" class="ui-dialog__foot">
					<slot name="footer" />
				</div>
			</component>
		</div>
	</Teleport>
</template>

<style scoped>
.ui-dialog-overlay {
	position: fixed;
	inset: 0;
	z-index: 100;
	display: flex;
	align-items: center;
	justify-content: center;
	padding: 24px;
	background: var(--surface-overlay);
	backdrop-filter: blur(4px);
}

.ui-dialog {
	position: relative;
	display: flex;
	flex-direction: column;
	max-width: 100%;
	max-height: 100%;
	overflow: hidden;
	background: var(--surface-card);
	border: 1px solid var(--border-subtle);
	border-radius: var(--radius-xl);
	box-shadow: var(--shadow-3);
}

.ui-dialog-overlay--split {
	padding-block: var(--space-4);
}

.ui-dialog--split {
	height: 540px;
}

/* the accent notch the title hangs from */
.ui-dialog::before {
	content: '';
	position: absolute;
	top: 0;
	left: 28px;
	width: 32px;
	height: 4px;
	background: var(--accent);
	border-radius: 0 0 3px 3px;
}

.ui-dialog__head {
	flex: none;
	display: flex;
	align-items: flex-start;
	gap: 12px;
	padding: 26px 18px 0 28px;
}

.ui-dialog__titles {
	flex: 1;
	min-width: 0;
	display: flex;
	flex-direction: column;
	gap: 6px;
	padding-top: 3px;
}

.ui-dialog__title-row {
	display: flex;
	align-items: center;
	gap: var(--space-3);
}

.ui-dialog__title {
	flex: 1;
	min-width: 0;
	font: 800 var(--fs-20) / var(--lh-snug) var(--font-display);
	letter-spacing: var(--tracking-display);
	text-transform: uppercase;
	color: var(--text-strong);
	text-wrap: balance;
}

/* a picture beside the title sits lower than the first line of text */
.ui-dialog__titles--lead {
	padding-top: 8px;
}

.ui-dialog__title--plain {
	text-transform: none;
	overflow-wrap: anywhere;
}

.ui-dialog__subtitle {
	font: var(--type-body-sm);
	color: var(--text-muted);
}

.ui-dialog__subtitle:has(.change-list) {
	max-height: min(28vh, 180px);
	overflow-y: auto;
	padding: 4px;
	margin: -4px;
}

.ui-dialog__tabs {
	flex: none;
	margin-top: 14px;
	padding: 0 28px;
}

.ui-dialog__body {
	min-height: 0;
	overflow-y: auto;
	padding: 18px 28px 26px;
	font: var(--type-body);
	color: var(--text-body);
}

.ui-dialog__body:empty {
	padding-block: 0 var(--space-5);
}

.ui-dialog--focused:focus-visible {
	outline: none;
	box-shadow: var(--shadow-3);
}
.ui-dialog--responsive .ui-dialog__head {
	max-height: 28vh;
	overflow: auto;
	overflow-wrap: anywhere;
}
.ui-dialog--responsive .ui-dialog__foot {
	flex-wrap: wrap;
}
@media (max-width: 540px) {
	.ui-dialog-overlay--responsive {
		padding: 10px;
	}
	.ui-dialog-overlay--responsive .ui-dialog__body {
		padding: 16px;
	}
	.ui-dialog-overlay--responsive .ui-dialog__head {
		padding: 20px 14px 0;
	}
	.ui-dialog-overlay--responsive .ui-dialog__foot {
		padding: 10px 12px;
	}
	.ui-dialog-overlay--responsive .ui-dialog__foot :deep(.ui-button) {
		padding-inline: 10px;
		font-size: var(--fs-13);
	}
}
.ui-dialog--split .ui-dialog__head {
	align-items: center;
	min-height: 72px;
	padding: var(--space-3) var(--space-5) var(--space-3) 28px;
	border-bottom: 1px solid var(--border-subtle);
}

.ui-dialog--split .ui-dialog__body {
	display: flex;
	flex: 1;
	padding: 0;
	overflow: hidden;
}

.ui-dialog__foot {
	flex: none;
	display: flex;
	align-items: center;
	justify-content: flex-end;
	gap: 8px;
	padding: 14px 20px 14px 28px;
	border-top: 1px solid var(--border-subtle);
}

.inline-host {
	display: contents;
}
.inline-host .ui-dialog {
	min-height: 0;
	min-width: 0;
	border-radius: var(--radius-lg);
	box-shadow: var(--shadow-1);
	container-type: inline-size;
}
.inline-host .ui-dialog::before {
	display: none;
}
.inline-host .ui-dialog__head {
	padding: var(--space-4) var(--space-5) 0;
	max-height: 28%;
	overflow: auto;
	overflow-wrap: anywhere;
}
.inline-host .ui-dialog__head--page {
	max-height: none;
	overflow: visible;
}
.inline-host .ui-dialog__head:has(+ .ui-dialog__tabs) {
	padding-bottom: var(--space-1);
}
.inline-host .ui-dialog__tabs {
	margin-top: var(--space-1);
	padding-inline: var(--space-5);
}
.inline-host .ui-dialog__body {
	flex: 1;
	padding: var(--space-4) var(--space-5);
}
.inline-host .ui-dialog__foot {
	padding: var(--space-2) var(--space-4);
}
@container (width < 490px) {
	.inline-host .ui-dialog__foot {
		flex-wrap: wrap;
	}
	.inline-host .ui-dialog__foot :deep(.ui-button) {
		padding-inline: var(--space-2);
		font-size: var(--fs-13);
	}
}
</style>
