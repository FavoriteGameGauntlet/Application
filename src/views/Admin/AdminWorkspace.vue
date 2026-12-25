<script setup lang="ts">
import { computed, ref, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
	providePanelState,
	providePageTab,
	usePageNavigation,
} from '../../composables/usePageState'
import {
	provideEditorDraft,
	type EditorDraft,
} from '../../composables/useEditorDraft'
import { useSessionStore } from '../../stores/sessionStore'
import {
	adminNavigation as navigation,
	interfacePages,
} from '../../interface/application'
import { RouteName } from '../../router/routeNames'
import UiIcon from '../../components/ui/UiIcon.vue'
import UiIconButton from '../../components/ui/UiIconButton.vue'
import UiDialog from '../../components/ui/UiDialog.vue'
import ConfirmDialog from '../../components/ConfirmDialog.vue'
import { sections, sectionOf, tiles } from './sections'

type Tab = { id: string; draft: EditorDraft }
const page = interfacePages.admin
const router = useRouter()
const session = useSessionStore()
// The parent remounts on a different section, wheel tab or access revision.
const current = sectionOf(useRoute())
const { admin } = usePageNavigation()
const workspace = providePanelState<{ tabs: Tab[] }>('admin-tabs', { tabs: [] })
const find = (id?: string) => sections.find((item) => item.id === id)
const tabs = computed(() =>
	workspace.tabs.map((tab) => ({ ...tab, section: find(tab.id)! })),
)
const tabStrip = ref<HTMLElement>()
const picking = ref(false)
const closing = ref<Tab>()
if (!session.isAdmin) void router.replace({ name: RouteName.Home })
else if (current) {
	if (!workspace.tabs.some((t) => t.id === current.id))
		workspace.tabs.push({ id: current.id, draft: {} })
	admin.value = current.to
	const tab = workspace.tabs.find((t) => t.id === current.id)!
	providePageTab(() => current.id)
	provideEditorDraft(
		session.isReadOnly && current.id !== RouteName.AdminParameters
			? {}
			: tab.draft,
	)
}
onMounted(() =>
	tabStrip.value
		?.querySelector('.selected')
		?.scrollIntoView({ block: 'nearest', inline: 'nearest' }),
)

function close(tab: Tab) {
	if (tab.draft.target !== undefined) closing.value = tab
	else void remove(tab)
}
async function remove(tab: Tab) {
	const index = workspace.tabs.findIndex((t) => t.id === tab.id)
	if (index < 0) return
	const next = workspace.tabs[index + 1] ?? workspace.tabs[index - 1]
	if (tab.id === current?.id) {
		const failed = await router.push(
			find(next?.id)?.to ?? { name: RouteName.Admin },
		)
		if (failed) return
	}
	workspace.tabs.splice(index, 1)
	if (!workspace.tabs.length) admin.value = { name: RouteName.Admin }
	closing.value = undefined
}
const drag = ref<{
	from: number
	to?: number
	start: number
	boxes: DOMRect[]
}>()
function startDrag(event: DragEvent, from: number) {
	const strip = tabStrip.value
	if (!strip) return
	// Keep the hit thresholds independent of the moving tabs.
	drag.value = {
		from,
		start: event.clientX + strip.scrollLeft,
		boxes: Array.from(strip.children, (el) => el.getBoundingClientRect()),
	}
	if (event.dataTransfer) {
		event.dataTransfer.effectAllowed = 'move'
		event.dataTransfer.setData(
			'application/x-fgg-admin-tab',
			tabs.value[from].id,
		)
	}
}
function preview(event: DragEvent) {
	if (!drag.value || !tabStrip.value) return
	event.preventDefault()
	const { from, start, boxes } = drag.value
	const dx = event.clientX + tabStrip.value.scrollLeft - start
	const edge = (dx < 0 ? boxes[from].left : boxes[from].right) + dx
	drag.value.to = boxes.filter(
		(box, i) => i !== from && box.left + box.width / 2 < edge,
	).length
}
function leave(event: DragEvent) {
	if (
		!drag.value ||
		(event.relatedTarget instanceof Node &&
			tabStrip.value?.contains(event.relatedTarget))
	)
		return
	drag.value.to = undefined
}
function tabTransform(index: number) {
	if (!drag.value) return
	const { from, to, boxes } = drag.value
	if (to === undefined || from === to) return
	const gap = boxes[1].left - boxes[0].right
	const step = boxes[from].width + gap
	if (index === from) {
		const edge = to < from ? 'left' : 'right'
		return `translateX(${boxes[to][edge] - boxes[from][edge]}px)`
	}
	if (from < index && index <= to) return `translateX(${-step}px)`
	if (to <= index && index < from) return `translateX(${step}px)`
}
function drop(event: DragEvent) {
	if (!drag.value) return
	event.preventDefault()
	const { from, to } = drag.value
	if (to !== undefined && from !== to) {
		const list = workspace.tabs
		list.splice(to, 0, list.splice(from, 1)[0])
	}
	drag.value = undefined
}
function scroll(event: WheelEvent) {
	const strip = event.currentTarget as HTMLElement
	strip.scrollLeft += event.deltaX || event.deltaY
}
</script>
<template>
	<div v-if="session.isAdmin && !current" class="desk">
		<header>
			<h1>{{ page.label }}</h1>
			<RouterLink v-if="tabs.length" :to="admin" class="resume"
				><UiIcon name="play" :size="16" />Продолжить</RouterLink
			>
		</header>
		<div class="tiles">
			<section
				v-for="(tile, i) in tiles"
				:key="tile.target.id"
				class="tile"
				:class="{ big: i < 2, low: i >= 6 }"
			>
				<svg viewBox="0 0 216 70" aria-hidden="true">
					<use :href="tile.motif" />
				</svg>
				<h2>
					<RouterLink :to="tile.target.to">{{ tile.title }}</RouterLink>
				</h2>
				<div class="links" v-if="tile.links.length > 1">
					<RouterLink v-for="link in tile.links" :key="link.id" :to="link.to">{{
						link.label
					}}</RouterLink>
				</div>
			</section>
		</div>
	</div>
	<div v-else-if="session.isAdmin && current" class="workspace">
		<nav :aria-label="page.label">
			<RouterLink
				class="home"
				:to="{ name: RouteName.Admin }"
				:title="page.label"
				:aria-label="page.label"
			>
				<svg
					width="20"
					height="20"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					aria-hidden="true"
				>
					<rect
						v-for="(x, i) in [3, 14, 3, 14]"
						:key="i"
						:x="x"
						:y="i < 2 ? 3 : 14"
						width="7"
						height="7"
						rx="1"
					/>
				</svg>
			</RouterLink>
			<div
				class="strip"
				ref="tabStrip"
				@wheel.prevent="scroll"
				:class="{ moving: drag?.to !== undefined }"
				@dragover="preview"
				@dragleave="leave"
				@drop="drop"
				@dragend="drag = undefined"
			>
				<div
					v-for="(tab, index) in tabs"
					:key="tab.id"
					class="tab"
					:class="{
						selected: current.id === tab.id,
						dragged: drag?.from === index,
					}"
					:style="{ transform: tabTransform(index) }"
					draggable="true"
					@dragstart="startDrag($event, index)"
					@auxclick.middle.prevent="close(tab)"
				>
					<RouterLink
						:to="tab.section.to"
						draggable="false"
						:aria-current="current.id === tab.id ? 'page' : 'false'"
					>
						<UiIcon :name="tab.section.icon" :size="16" />{{
							tab.section.label
						}}
						<span
							v-if="tab.draft.target !== undefined"
							class="dirty"
							role="img"
							aria-label="Черновик"
							title="Черновик"
						></span>
					</RouterLink>
					<UiIconButton
						class="close"
						icon="x"
						size="sm"
						:label="'Закрыть «' + tab.section.label + '»'"
						@click="close(tab)"
					/>
				</div>
			</div>
			<UiIconButton
				icon="plus"
				size="sm"
				:label="navigation.openTab.label"
				@click="picking = true"
			/>
		</nav>
		<RouterView />
		<UiDialog
			:open="picking"
			:location="navigation.openTab"
			:width="600"
			@close="picking = false"
		>
			<div class="picker">
				<div v-for="tile in tiles" :key="tile.target.id" class="picker__group">
					<RouterLink
						v-for="section in tile.links"
						:key="section.id"
						:to="section.to"
						@click="picking = false"
					>
						<UiIcon :name="section.icon" :size="18" />{{ section.label
						}}<UiIcon
							v-if="tabs.some((t) => t.id === section.id)"
							name="check"
							:size="16"
						/>
					</RouterLink>
				</div>
			</div>
		</UiDialog>
		<ConfirmDialog
			:open="!!closing"
			:location="navigation.closeTab"
			:text="
				'Изменения в разделе «' + find(closing?.id)?.label + '» будут потеряны.'
			"
			ok-label="Закрыть"
			cancel-label="Остаться"
			@close="closing = undefined"
			@confirm="closing && remove(closing)"
		/>
	</div>
</template>
<style scoped>
.desk,
.workspace {
	display: flex;
	flex-direction: column;
	flex: 1;
	min-height: 0;
	container: admin / size;
}
.desk {
	gap: clamp(12px, 2.4vh, 24px);
	padding-top: var(--space-4);
	overflow: auto;
}
header,
nav,
.tab,
.strip,
a,
.links {
	display: flex;
	align-items: center;
}
header {
	justify-content: space-between;
}
h1,
h2 {
	margin: 0;
	letter-spacing: var(--tracking-display);
	text-transform: uppercase;
}
h1 {
	font: var(--type-h1);
}
h2 {
	font: var(--type-h3);
}
a {
	gap: var(--space-2);
	text-decoration: none;
	font: var(--form-control-font);
	font-weight: 600;
	border-radius: var(--radius-sm);
}
.tiles {
	flex: 1;
	display: grid;
	grid-template-columns: repeat(4, minmax(0, 1fr));
	grid-template-rows: minmax(138px, 1.3fr) minmax(105px, 1fr) minmax(
			74px,
			0.66fr
		);
	gap: clamp(12px, 2.4vh, 24px);
	max-height: 720px;
}
.tile,
.resume {
	background: var(--surface-card);
	border: 1px solid var(--border-subtle);
	box-shadow: var(--shadow-1);
}
.tile {
	position: relative;
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: var(--space-4);
	border-radius: var(--radius-lg);
	padding: 0 var(--space-5);
}
.tile:focus-within,
.tile:hover {
	box-shadow: var(--shadow-2);
	border-color: var(--accent);
}
.tile h2 a {
	font: inherit;
	letter-spacing: inherit;
}
.tile h2 a:hover {
	color: var(--accent);
}
.tile h2 a:after {
	content: '';
	position: absolute;
	inset: 0;
}
.tile svg {
	width: 100%;
	height: 46%;
	max-width: 290px;
	max-height: 120px;
}
.big,
.low {
	grid-column: span 2;
	align-items: flex-start;
}
.big h2 {
	font: var(--type-h2);
}
.big svg {
	position: absolute;
	width: 48%;
	right: 0;
	top: 3%;
	height: 52%;
}
.low {
	flex-direction: row;
	align-items: center;
	justify-content: space-between;
}
.low svg {
	width: 36%;
	height: 76%;
	order: 1;
}
.low h2 {
	font-size: var(--fs-20);
}
.links {
	flex-wrap: wrap;
	gap: 6px;
	margin-top: var(--space-2);
}
.links a,
.resume {
	position: relative;
	padding: 0 10px;
	height: 34px;
	font-size: var(--fs-14);
}
.links a {
	background: var(--surface-page);
}
.links a:hover,
.resume:hover {
	background: var(--accent);
	color: var(--text-on-accent);
}
nav {
	height: 56px;
	gap: 6px;
	flex: none;
}
nav > button,
.home {
	flex: none;
}
.home {
	padding: var(--space-2);
}
.strip {
	min-width: 0;
	overflow: auto;
	scrollbar-width: none;
	gap: var(--space-1);
}
.strip::-webkit-scrollbar {
	display: none;
}
.tab {
	position: relative;
	flex: none;
	border-radius: var(--radius-sm);
}
.tab a,
.picker a {
	height: 36px;
	padding: 0 8px;
	font-size: var(--fs-14);
}
.tab a {
	padding-right: calc(var(--space-10) + var(--space-1));
	color: var(--text-muted);
	border-radius: 0;
}
.tab .close {
	position: absolute;
	right: var(--space-1);
	--ui-icon-button-bg-hover: var(--border-default);
}
.tab.selected {
	background: var(--surface-card);
	box-shadow: inset 0 -3px var(--accent);
}
.moving .dragged {
	background: var(--accent-soft);
	outline: 1px dashed var(--accent);
	outline-offset: -1px;
}
@media (prefers-reduced-motion: no-preference) {
	.moving .tab:not(.dragged) {
		transition: transform var(--dur-fast) var(--ease-out);
	}
}
.selected a,
.tab:hover a {
	color: var(--text-strong);
}
.home:hover,
.tab:hover,
.picker a:hover {
	color: var(--text-strong);
	background: var(--surface-sunken);
}
.dirty {
	border-radius: 50%;
	width: 7px;
	height: 7px;
	background: var(--accent);
}
.picker {
	column-count: 2;
	column-gap: var(--space-5);
}
.picker__group {
	break-inside: avoid;
}
.picker a {
	margin-bottom: var(--space-1);
}
@container admin (height < 630px) {
	.workspace :deep(.page-header) {
		display: none;
	}
	nav {
		height: 50px;
	}
	h1 {
		font: var(--type-h2);
	}
}
@container admin (width < 1100px) {
	.big h2 {
		font: var(--type-h3);
	}
	.tile {
		padding-inline: var(--space-4);
		gap: var(--space-2);
	}
	.links a {
		font-size: var(--fs-13);
		padding-inline: 7px;
	}
	h2,
	.low h2 {
		font-size: var(--fs-18);
	}
}
@container admin (width < 920px) {
	.low svg {
		width: 27%;
	}
	.big svg {
		height: 36%;
	}
	.links {
		margin-top: 0;
	}
}
</style>
