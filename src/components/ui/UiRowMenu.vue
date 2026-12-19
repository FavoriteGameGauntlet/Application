<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import UiIcon from './UiIcon.vue'
import UiButton from './UiButton.vue'
import UiIconButton from './UiIconButton.vue'
import UiPopover from './UiPopover.vue'

type RowMenuItem = {
	label: string
	icon: string
	/** red, and set apart from the items above it by a line */
	danger?: boolean
	separatorBefore?: boolean
	disabledReason?: string
	select: () => void
}

export type RowMenuItems = readonly [RowMenuItem, ...RowMenuItem[]]

type Props = {
	items?: RowMenuItems
	/** the name of the button and of the menu for a screen reader */
	label?: string
	disabledReason?: string
	showTrigger?: boolean
	contextOnly?: boolean
	inline?: 'icons' | 'labeled'
}

const {
	items,
	label = 'Действия',
	disabledReason,
	showTrigger,
	contextOnly,
} = defineProps<Props>()
const emit = defineEmits<{ open: [] }>()

const kebab = useTemplateRef<HTMLButtonElement>('kebab')
const point = useTemplateRef('point')
const row = useTemplateRef('row')
const menu = useTemplateRef<HTMLElement>('menu')
const isOpen = ref(false)
const disabled = computed(() => !items)

watch(disabled, (value) => {
	if (value) isOpen.value = false
})

async function openMenu() {
	if (disabled.value) return
	if (!isOpen.value) {
		isOpen.value = true
		emit('open')
		await nextTick()
	}
	menu.value
		?.querySelector<HTMLButtonElement>('button:enabled')
		?.focus({ preventScroll: true })
}

function toggleMenu() {
	if (isOpen.value) isOpen.value = false
	else void openMenu()
}

function onContextMenu(event: MouseEvent) {
	if (
		event.target instanceof Element &&
		event.target.closest('input, textarea, [contenteditable="true"]')
	)
		return
	event.preventDefault()
	if (point.value && row.value) {
		const rect = row.value.getBoundingClientRect()
		point.value.style.left = `${((event.clientX - rect.left) / rect.width) * 100}%`
		point.value.style.top = `${((event.clientY - rect.top) / rect.height) * 100}%`
	}
	void openMenu()
}

function closeMenu() {
	if (contextOnly && menu.value?.contains(document.activeElement))
		row.value
			?.querySelector<HTMLElement>('button, a')
			?.focus({ preventScroll: true })
	isOpen.value = false
}

function pick(item: RowMenuItem) {
	if (disabled.value || disabledReason || item.disabledReason) return
	closeMenu()
	kebab.value?.focus({ preventScroll: true })
	item.select()
}
</script>

<template>
	<div v-if="inline" class="ui-row-menu__buttons">
		<template v-for="(item, i) in items" :key="item.label">
			<UiButton
				v-if="inline === 'labeled' && i === 0"
				variant="outline"
				:icon="item.icon"
				:disabled="!!(disabledReason || item.disabledReason)"
				:title="disabledReason || item.disabledReason"
				@click="pick(item)"
				>{{ item.label }}</UiButton
			>
			<UiIconButton
				v-else
				:icon="item.icon"
				:label="item.label"
				:title="disabledReason || item.disabledReason || item.label"
				:disabled="!!(disabledReason || item.disabledReason)"
				:class="{ 'ui-row-menu__item--danger': item.danger }"
				@click="pick(item)"
			/>
		</template>
	</div>
	<div
		v-else
		ref="row"
		class="ui-row-menu"
		:class="{
			'ui-row-menu--open': isOpen,
			'ui-row-menu--show-trigger': showTrigger,
		}"
		@contextmenu="onContextMenu"
	>
		<slot />

		<span
			v-if="contextOnly"
			ref="point"
			class="ui-row-menu__point"
			aria-hidden="true"
		></span>
		<div
			v-else
			class="ui-row-menu__action"
			:role="$attrs.role === 'row' ? 'cell' : undefined"
		>
			<button
				ref="kebab"
				class="ui-row-menu__kebab"
				type="button"
				:aria-label="label"
				:title="disabled ? 'Нет доступных действий' : label"
				:disabled
				:aria-haspopup="disabled ? undefined : 'menu'"
				:aria-expanded="disabled ? undefined : isOpen"
				@click.stop="toggleMenu"
				@keydown.down.prevent="openMenu"
			>
				<UiIcon name="ellipsis" :size="18" />
			</button>
		</div>

		<UiPopover
			v-if="items"
			:open="isOpen"
			:anchor="point ?? kebab"
			:min-width="212"
			@close="closeMenu"
		>
			<div ref="menu" role="menu" :aria-label="label" @click.stop>
				<template v-for="(item, i) in items" :key="item.label">
					<div
						v-if="
							i > 0 &&
							(item.separatorBefore || (item.danger && !items[i - 1].danger))
						"
						class="ui-row-menu__sep"
						role="separator"
					></div>
					<button
						class="ui-row-menu__item"
						:class="{ 'ui-row-menu__item--danger': item.danger }"
						type="button"
						role="menuitem"
						:disabled="!!(disabledReason || item.disabledReason)"
						:aria-label="item.label"
						:aria-description="disabledReason || item.disabledReason"
						@click="pick(item)"
					>
						<UiIcon :name="item.icon" :size="16" />
						<span>{{ item.label }}</span>
					</button>
				</template>
			</div>
		</UiPopover>
	</div>
</template>

<style scoped>
.ui-row-menu__buttons {
	display: flex;
	align-items: center;
	gap: var(--space-1);
	margin-inline-start: auto;
}

.ui-row-menu {
	position: relative;
}

.ui-row-menu__point {
	position: absolute;
	pointer-events: none;
}

.ui-row-menu__action {
	position: absolute;
	top: 50%;
	right: 16px;
	display: flex;
	transform: translateY(-50%);
}

.ui-row-menu__kebab {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	width: 32px;
	height: 32px;
	padding: 0;
	color: var(--text-strong);
	background: transparent;
	border: 0;
	border-radius: var(--radius-sm);
	cursor: pointer;
	opacity: 0;
}

.ui-row-menu:hover .ui-row-menu__kebab,
.ui-row-menu--show-trigger .ui-row-menu__kebab,
.ui-row-menu--open .ui-row-menu__kebab,
.ui-row-menu__kebab:focus-visible {
	opacity: 1;
}

.ui-row-menu__kebab:disabled {
	color: var(--text-muted);
	cursor: default;
	opacity: 1;
}

.ui-row-menu__kebab:enabled:hover,
.ui-row-menu--open .ui-row-menu__kebab {
	background: var(--border-subtle);
}

.ui-row-menu__item {
	display: flex;
	align-items: center;
	gap: 12px;
	width: 100%;
	min-height: 40px;
	padding: 8px 12px;
	font: 600 14px / 1 var(--font-body);
	text-align: left;
	color: var(--text-strong);
	background: transparent;
	border: 0;
	border-radius: var(--radius-sm);
	cursor: pointer;
}

.ui-row-menu__item:enabled:hover,
.ui-row-menu__item:enabled:focus-visible {
	background: var(--surface-sunken);
}

.ui-row-menu__item--danger {
	color: var(--danger-text);
}

.ui-row-menu__item:disabled {
	color: var(--text-muted);
	cursor: default;
}

.ui-row-menu__sep {
	height: 1px;
	margin: 6px 4px;
	background: var(--border-default);
}
</style>
