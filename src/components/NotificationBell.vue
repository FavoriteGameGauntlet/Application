<script setup lang="ts">
import { Temporal } from '@js-temporal/polyfill'
import { computed, onBeforeUnmount, useTemplateRef, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useClickOutside } from '../composables/useClickOutside'
import { accountInterface } from '../interface/application'
import { useScaleStore } from '../stores/scaleStore'
import { useResourcesStore } from '../stores/resourcesStore'
import { useSessionStore } from '../stores/sessionStore'
import { useAuthStore } from '../stores/authStore'
import { RouteName } from '../router/routeNames'
import { useToastStore, type NotificationHistory } from '../stores/toastStore'
import { dayOf, formatDay, formatHistoryDay } from '../utils/calendar'
import { quantity } from '../utils/quantity'
import UiIconButton from './ui/UiIconButton.vue'
import UiIcon from './ui/UiIcon.vue'
import UiToast from './ui/UiToast.vue'

const { inParty } = defineProps<{ inParty?: boolean }>()
const emit = defineEmits<{ open: [] }>()
const label = accountInterface.children.notifications.label
const store = useToastStore()
const scale = useScaleStore()
const root = useTemplateRef('root')
const trigger = useTemplateRef('trigger')
const list = useTemplateRef('list')
const router = useRouter()
const session = useSessionStore()
const auth = useAuthStore()
const resources = useResourcesStore()
const pending = computed(() => {
	const season = session.season
	if (
		!inParty ||
		!season?.access.canRead ||
		!season.access.canWrite ||
		!session.login ||
		session.login !== auth.login
	)
		return
	const changes = resources.pendingEndChanges[session.login]
	if (!changes?.length) return
	const seen = store.history?.effects?.[season.id]
	const ids = changes.map((item) => item.id)
	const unread = ids.some((id) => !seen?.ids.includes(id))
	if (!unread && seen?.dismissed) return
	return { party: season.id, ids, unread }
})
const unread = computed(() => store.history?.unread || pending.value?.unread)
watch([() => store.historyOpen, pending], ([open, notice]) => {
	if (open && notice?.unread) store.markEffectsRead(notice.party, notice.ids)
})

const groups = computed(() => {
	if (!store.historyOpen) return []
	const today = Temporal.Now.plainDateISO()
	const yesterday = today.subtract({ days: 1 })
	const days = new Map<string, NotificationHistory['items']>()
	for (const item of store.history?.items ?? []) {
		const day = dayOf(item.at)
		const entries = days.get(day)
		if (entries) entries.push(item)
		else days.set(day, [item])
	}

	const heading = (day: string) => {
		if (today.equals(day)) return 'Сегодня'
		if (yesterday.equals(day)) return 'Вчера'
		return Temporal.PlainDate.from(day).year === today.year
			? formatDay(day)
			: formatHistoryDay(day)
	}
	return Array.from(days, ([day, items]) => ({
		day,
		title: heading(day),
		items,
	}))
})

const close = () => store.setHistoryOpen(false)
const focusTrigger = () => trigger.value?.$el.focus({ preventScroll: true })
const toggle = () => {
	if (!store.historyOpen) emit('open')
	store.setHistoryOpen(!store.historyOpen)
}

const clear = () => {
	store.clearHistory(pending.value?.party)
	focusTrigger()
}

function openEffects() {
	close()
	void router.push({
		name: RouteName.Resources,
		params: { tab: 'effects' },
		query: { pending: '1' },
	})
}

const onKeydown = (event: KeyboardEvent) => {
	if (event.key !== 'Escape' || event.isComposing) return
	event.stopPropagation()
	close()
	focusTrigger()
}

const onFocus = (event: FocusEvent) => {
	if (!root.value?.contains(event.target as Node)) close()
}

useClickOutside(root, close)
onBeforeUnmount(close)
watch(
	() => store.historyOpen,
	(open, _, onCleanup) => {
		if (!open) return
		document.addEventListener('keydown', onKeydown, true)
		document.addEventListener('focusin', onFocus)
		onCleanup(() => {
			document.removeEventListener('keydown', onKeydown, true)
			document.removeEventListener('focusin', onFocus)
		})
	},
)
watch(
	() => store.history?.items,
	() => {
		if (list.value) list.value.scrollTop = 0
	},
	{ flush: 'post' },
)
</script>

<template>
	<div ref="root" class="notices">
		<UiIconButton
			ref="trigger"
			type="button"
			icon="bell"
			:label
			:aria-expanded="store.historyOpen"
			:aria-description="unread ? 'Есть новые уведомления' : undefined"
			:aria-controls="store.historyOpen ? 'notifications' : undefined"
			@click="toggle"
		/>
		<span v-if="unread" class="attention-dot" aria-hidden="true"></span>
		<section
			v-if="store.historyOpen"
			id="notifications"
			class="notices__panel"
			:aria-label="label"
			:style="{ '--notices-zoom': scale.scale / 100 }"
		>
			<header class="notices__head">
				<h2>{{ label }}</h2>
				<button
					type="button"
					class="notices__clear"
					:disabled="!groups.length && !pending"
					@click="clear"
				>
					Очистить всё
				</button>
			</header>
			<div
				v-if="groups.length || pending"
				ref="list"
				class="notices__list"
				tabindex="0"
				role="region"
				aria-label="История уведомлений"
			>
				<button
					v-if="pending"
					type="button"
					class="notices__effects"
					@click="openEffects"
				>
					<UiIcon name="clock" :size="20" color="var(--info)" />
					<span class="notices__message">
						У вас {{ quantity(pending.ids.length, 'завершённый эффект') }}
						<span>Перейти к ожидающим эффектам</span>
					</span>
					<UiIcon name="chevron-right" :size="16" />
				</button>
				<template v-for="group in groups" :key="group.day">
					<h3>{{ group.title }}</h3>
					<UiToast
						v-for="(item, index) in group.items"
						:key="index"
						:at="item.at"
						:title="item.title"
						:tone="item.tone"
						:text="item.text"
					/>
				</template>
			</div>
			<p v-else class="notices__empty" role="status">Уведомлений пока нет</p>
		</section>
	</div>
</template>

<style scoped>
.notices {
	position: relative;
	display: flex;
	flex: none;
}

.notices .attention-dot {
	top: 7px;
	right: 7px;
}

.notices > button:hover + .attention-dot {
	box-shadow: 0 0 0 2px var(--surface-sunken);
}

.notices > button[aria-expanded='true'],
.notices__clear:hover:enabled {
	background: var(--surface-sunken);
}

.notices__panel {
	position: absolute;
	top: 46px;
	right: 0;
	display: flex;
	flex-direction: column;
	width: 406px;
	max-height: min(
		532px,
		calc(100dvh / var(--notices-zoom) - var(--topbar-h) - var(--space-5))
	);
	overflow: hidden;
	background: var(--surface-card);
	border: 1px solid var(--border-subtle);
	border-radius: var(--radius-md);
	box-shadow: var(--shadow-3);
}

.notices__head {
	display: flex;
	flex: none;
	align-items: center;
	justify-content: space-between;
	padding: var(--space-3) var(--space-2) var(--space-3) var(--space-5);
	border-bottom: 1px solid var(--border-subtle);
}

.notices__head h2 {
	margin: 0;
	color: var(--text-strong);
	font: var(--type-h4);
}

.notices__clear {
	height: var(--space-8);
	padding-inline: var(--space-3);
	font: 700 13px / 1 var(--font-display);
	letter-spacing: var(--tracking-label);
	text-transform: uppercase;
	color: var(--text-strong);
	border-radius: var(--radius-sm);
	cursor: pointer;
}

.notices__clear:disabled {
	opacity: 0.4;
	cursor: not-allowed;
}

.notices__list {
	overflow-y: auto;
	overscroll-behavior: contain;
	scrollbar-color: var(--border-default) transparent;
	scrollbar-width: thin;
}

.notices__list:focus-visible {
	outline: 2px solid var(--focus-ring);
	outline-offset: -2px;
}

.notices__effects {
	display: flex;
	align-items: center;
	gap: var(--space-3);
	width: 100%;
	padding: 14px var(--space-5);
	font: 700 15px / 1.3 var(--font-display);
	color: var(--text-strong);
	text-align: left;
	cursor: pointer;
}
.notices__effects:hover {
	background: var(--surface-sunken);
}
.notices__message {
	flex: 1;
}
.notices__message span {
	display: block;
	margin-top: 2px;
	font: var(--type-body-sm);
	color: var(--text-muted);
}

.notices__list h3 {
	position: sticky;
	top: 0;
	margin: 0;
	padding: 10px var(--space-5);
	font: var(--type-label);
	letter-spacing: var(--tracking-label);
	text-transform: uppercase;
	color: var(--text-muted);
	background: var(--surface-page);
}

.notices__empty {
	margin: 0;
	padding: var(--space-10) var(--space-5);
	text-align: center;
	color: var(--text-muted);
	font: var(--type-body-sm);
}
</style>
