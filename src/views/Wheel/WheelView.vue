<script setup lang="ts">
import {
	computed,
	nextTick,
	onBeforeUnmount,
	onMounted,
	ref,
	useTemplateRef,
	watch,
} from 'vue'
import type { WheelGroup } from '../../api-facade/contracts'
import RewardPopover from '../../components/RewardPopover.vue'
import UiBadge from '../../components/ui/UiBadge.vue'
import UiButton from '../../components/ui/UiButton.vue'
import UiChange from '../../components/ui/UiChange.vue'
import UiHoldButton from '../../components/ui/UiHoldButton.vue'
import UiIcon from '../../components/ui/UiIcon.vue'
import UiIconButton from '../../components/ui/UiIconButton.vue'
import UiPageHeader from '../../components/ui/UiPageHeader.vue'
import UiTabs from '../../components/ui/UiTabs.vue'
import {
	type CardSource,
	useResourceCard,
} from '../../composables/useResourceCard'
import { RouteName } from '../../router/routeNames'
import {
	enableWheelSound,
	playWheelAudio,
	stopWheelCharge,
} from '../../services/wheelSound'
import { useCurrentGameStore } from '../../stores/currentGameStore'
import { useResourcesStore } from '../../stores/resourcesStore'
import {
	useWheelStore,
	WheelFormat,
	type WheelTab,
} from '../../stores/wheelStore'
import { useWheelSoundStore } from '../../stores/wheelSoundStore'
import {
	resourceOfEntry,
	type CatalogTone,
	itemEntryTone,
} from '../../components/catalogTable'
import { formatCost, type Change } from '../../utils/formatResource'
import { affordableSpins } from '../../utils/payment'
import { quantityUnit } from '../../utils/quantity'
import { wheelEntryNoun } from '../../utils/wheelLabels'
import { useSessionStore } from '../../stores/sessionStore'
import { useToastStore } from '../../stores/toastStore'
import UseDialog from '../../components/UseDialog.vue'
import PaymentDialog from '../../components/PaymentDialog.vue'
import WheelMosaic from './components/WheelMosaic.vue'
import WheelTape from './components/WheelTape.vue'
import wheelHeaderUrl from './wheel-header.svg?no-inline'
import { interfacePages as pages } from '../../interface/application'

const currentGameStore = useCurrentGameStore()
const resourcesStore = useResourcesStore()
const wheelStore = useWheelStore()
const wheelSound = useWheelSoundStore()

const spinLabel = 'Крутить колесо'
const spinControl = useTemplateRef<HTMLElement>('spin-control')

watch(
	() => wheelStore.canSkipAnimation,
	(canSkip) => {
		const control = spinControl.value
		if (!canSkip && control?.contains(document.activeElement)) {
			void nextTick(() => control.querySelector('button')?.focus())
		}
	},
)

const spin = () => {
	if (sessionStore.isReadOnly) return

	void enableWheelSound().then(async () => {
		playWheelAudio(await wheelSound.playback('release'))
	})
	return wheelStore.spin()
}

const startCharge = (elapsedMs: number) => {
	if (sessionStore.isReadOnly) return

	void enableWheelSound()
	wheelSound.playCharge(elapsedMs)
}

const spinButtonProps = computed(() =>
	wheelStore.chargeEnabled
		? {
				label: spinLabel,
				durationMs: wheelSound.chargeDurationMs,
				cooldown: true,
				fill: true,
				title: 'Удерживай, чтобы прокрутить колесо',
				onHoldStart: startCharge,
				onHoldEnd: stopWheelCharge,
				onConfirm: spin,
			}
		: { onClick: spin },
)

/** «Билет на колесо ×2», «50 золота»: a fact each; none when the spin of the group is free */
const costRows = (group: WheelGroup) =>
	group.cost.map((r) => formatCost(r, resourcesStore.pointTypes))

const sessionStore = useSessionStore()

const tickets = computed(() => {
	const groups =
		wheelStore.tab === 'games' ? wheelStore.gameGroups : wheelStore.changeGroups
	const resources = resourcesStore.byUser[sessionStore.login]

	return groups.map((group) => ({
		group,
		count: wheelStore.availableCount(group),
		spins: group.cost.some(
			(c) => c.kind === 'points' && !resourcesStore.visiblePointIds.has(c.id),
		)
			? null
			: affordableSpins(group.cost, resources),
	}))
})

const groupName = (group: WheelGroup) =>
	group.kind === 'wishlist' ? 'Твой список желаемого' : group.name

/** a game can't be spun while another one is being played */
const gameInProgress = computed(
	() => wheelStore.tab === 'games' && !!currentGameStore.current?.game,
)

const tabs = [
	{ value: 'points', label: pages.wheel.children.changes.label },
	{ value: 'games', label: pages.wheel.children.games.label },
]

const emptyText = computed(() => {
	switch (wheelStore.group?.kind) {
		case 'wishlist':
			return 'Список желаемого пуст'
		case 'games':
			return 'В группе нет игр'
		case 'changes':
			return 'В группе нет пунктов'
		default:
			return wheelStore.tab === 'games' ? 'Нет источников' : 'Нет групп'
	}
})

const changeTones: Record<CatalogTone, Change['tone']> = {
	plus: 'plus',
	minus: 'minus',
	plain: 'neutral',
}

/** what the entry changes by itself: green adds, red takes, an action on a picked copy has no colour */
const resultChanges = computed(() =>
	(wheelStore.resultEntry?.entries ?? []).map((r) => ({
		text: r.text ?? '',
		tone: changeTones[itemEntryTone(r)],
		resource: resourceOfEntry(r),
	})),
)

const { trigger, preview, close } = useResourceCard()
const groupCard = (group: WheelGroup): CardSource =>
	group.kind === 'wishlist'
		? {
				kind: 'wishlist',
				name: groupName(group),
				count: wheelStore.availableCount(group),
				cost: group.cost,
			}
		: { kind: 'wheel-ref', category: group.kind, groupId: group.id }
const costChanges = (group: WheelGroup): Change[] =>
	costRows(group).map((text, index) => ({
		text: '−' + text,
		tone: 'minus',
		resource: group.cost[index],
	}))

const showResult = computed(
	() => !!wheelStore.shownResult && !wheelStore.spinning && !wheelStore.loading,
)

watch(
	[() => wheelStore.spinning, showResult],
	async ([spinning, visible], [wasSpinning], onCleanup) => {
		if (!wasSpinning || spinning || !visible) return

		let cancelled = false
		let source: AudioBufferSourceNode | undefined
		onCleanup(() => {
			cancelled = true
			source?.stop()
		})

		const audio = await wheelSound.playback('award')
		if (!cancelled) source = playWheelAudio(audio)
	},
	{ flush: 'post' },
)

/** the result keeps what it does to itself until the player opens it, as in the generator the testers know */
const resultOpen = ref(false)

const resultHasBody = computed(
	() =>
		!!wheelStore.result?.result.description ||
		resultChanges.value.length > 0 ||
		!!wheelStore.result?.result.isManualChange,
)

const resultClosed = computed(() => resultHasBody.value && !resultOpen.value)

// every new result, another group and a new visit of the screen start closed
watch(
	() => wheelStore.shownResult,
	() => {
		resultOpen.value = false
	},
)

const entryCards = computed(() => {
	const group = wheelStore.group
	if (
		!group ||
		group.kind === 'wishlist' ||
		wheelStore.spinning ||
		wheelStore.loading
	)
		return
	const cards = new Map<string, CardSource>()
	for (const entry of group.entries) {
		if (resultClosed.value && entry.name === wheelStore.result?.result.name)
			continue
		cards.set(entry.name, {
			kind: 'wheel-ref',
			category: group.kind,
			groupId: group.id,
			id: entry.id,
		})
	}
	return cards
})
watch([() => wheelStore.spinning, () => wheelStore.group?.id], close)
const onResultAction = () => {
	if (resultClosed.value) resultOpen.value = true
	else wheelStore.apply()
}

// the tickets count the spins the user's resources pay for; set up here, not in
// onMounted, so the first frame is already the empty one
resourcesStore.loadMine().catch((e) => useToastStore().error(e))
wheelStore.open()

/** the width of a ticket and the gap after it, the buttons of the strip move by one ticket */
const TICKET_STEP = 280

const ticketsEl = ref<HTMLElement>()
const canPrev = ref(false)
const canNext = ref(false)

const updateStrip = () => {
	const el = ticketsEl.value

	if (!el) return

	canPrev.value = el.scrollLeft > 1
	canNext.value = el.scrollLeft + el.clientWidth < el.scrollWidth - 1
}

const scrollStrip = (direction: -1 | 1) =>
	ticketsEl.value?.scrollBy({
		left: direction * TICKET_STEP,
		behavior: 'smooth',
	})

// the wheel of a mouse moves the strip sideways, a touchpad does it by itself
const onStripWheel = (e: WheelEvent) => {
	const el = ticketsEl.value

	if (!el || el.scrollWidth <= el.clientWidth) return

	if (Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return

	e.preventDefault()
	el.scrollLeft += e.deltaY
}

const revealSelected = () =>
	ticketsEl.value?.querySelector('[aria-pressed="true"]')?.scrollIntoView({
		inline: 'nearest',
		block: 'nearest',
		behavior: 'smooth',
	})

// after the tickets are drawn: the selected one comes into view, the buttons follow
watch(
	() => [wheelStore.group?.id, wheelStore.tab, wheelStore.loading],
	() => {
		revealSelected()
		updateStrip()
	},
	{ flush: 'post' },
)

let stripObserver: ResizeObserver | undefined

onMounted(() => {
	if (!ticketsEl.value) return

	stripObserver = new ResizeObserver(updateStrip)
	stripObserver.observe(ticketsEl.value)
})

onBeforeUnmount(() => {
	stripObserver?.disconnect()
	stopWheelCharge()
	wheelStore.close()
})
</script>

<template>
	<div class="wheel">
		<UiPageHeader
			:location="pages.wheel"
			:motif="`${wheelHeaderUrl}#wheel-header`"
		/>

		<UiTabs
			:model-value="wheelStore.tab"
			:items="tabs"
			@update:model-value="wheelStore.setTab($event as WheelTab)"
		/>

		<div class="strip">
			<UiIconButton
				v-if="canPrev || canNext"
				icon="chevron-left"
				variant="outline"
				label="Назад"
				:disabled="!canPrev"
				@click="scrollStrip(-1)"
			/>
			<div
				ref="ticketsEl"
				class="tickets"
				@scroll="updateStrip"
				@wheel="onStripWheel"
			>
				<div
					v-for="{ group, count, spins } in tickets"
					:key="group.id"
					class="ticket"
				>
					<button
						type="button"
						class="ticket__button"
						:class="{
							'ticket__button--on': group.id === wheelStore.group?.id,
							'ticket__button--off':
								wheelStore.spinning && group.id !== wheelStore.group?.id,
						}"
						:aria-pressed="group.id === wheelStore.group?.id"
						:disabled="wheelStore.spinning"
						@click="wheelStore.setGroup(group.id)"
					>
						<span class="ticket__bar"></span>
						<span
							class="ticket__name"
							:class="{ 'ticket__name--link': group.kind === 'wishlist' }"
							v-bind="preview(groupCard(group))"
							>{{ groupName(group) }}</span
						>
						<RewardPopover
							v-if="group.cost.length > 1"
							v-slot="{ bindings }"
							:title="pages.wheel.children.cost.label"
							:changes="costChanges(group)"
						>
							<span class="ticket__cost" data-card-source v-bind="bindings">
								<UiChange tone="minus" class="ticket__pill"
									><span class="ticket__ellipsis" data-card-label
										>−{{ costRows(group)[0] }}</span
									></UiChange
								>
								<UiChange class="ticket__more"
									>+{{ group.cost.length - 1 }}</UiChange
								>
							</span>
						</RewardPopover>
						<span v-else class="ticket__cost" v-bind="preview(group.cost[0])">
							<UiChange
								v-if="group.cost.length"
								tone="minus"
								class="ticket__pill"
								><span class="ticket__ellipsis" data-card-label
									>−{{ costRows(group)[0] }}</span
								></UiChange
							>
							<UiChange v-else tone="plus">бесплатно</UiChange>
						</span>
						<span class="ticket__stats">
							<span class="ticket__stat">
								<span class="ticket__value" :title="String(count)">{{
									count
								}}</span>
								<span class="ticket__label">{{
									wheelEntryNoun(group.kind, count)
								}}</span>
							</span>
							<span class="ticket__stat">
								<span
									class="ticket__value"
									:title="spins?.toString()"
									:aria-hidden="spins === undefined"
									>{{ spins === null ? '—' : (spins ?? '∞') }}</span
								>
								<span class="ticket__label">{{
									spins == null ? 'прокрутов' : quantityUnit(spins, 'прокрут')
								}}</span>
								<span v-if="spins === undefined" class="ticket__accessible"
									>без ограничений</span
								>
							</span>
						</span>
					</button>
					<RouterLink
						v-if="group.kind === 'wishlist'"
						class="ticket__link"
						:to="{ name: RouteName.Games }"
						aria-label="Открыть список желаемого"
						title="Открыть список желаемого"
					>
						<UiIcon name="arrow-right" :size="16" />
					</RouterLink>
				</div>
			</div>
			<UiIconButton
				v-if="canPrev || canNext"
				icon="chevron-right"
				variant="outline"
				label="Вперёд"
				:disabled="!canNext"
				@click="scrollStrip(1)"
			/>
		</div>

		<component
			:is="
				wheelStore.displayFormat === WheelFormat.Mosaic
					? WheelMosaic
					: WheelTape
			"
			role="region"
			:aria-label="pages.wheel.children.display.label"
			:entries="wheelStore.pool"
			:cards-by-name="entryCards"
			:animating="wheelStore.animating"
			:target="wheelStore.landing?.resultIndex"
			:winner="showResult ? wheelStore.shownResult?.resultIndex : undefined"
			:busy="gameInProgress"
			:loading="wheelStore.loading || !wheelStore.formatReady"
			:empty-text="emptyText"
			@landed="wheelStore.landed()"
		/>

		<div ref="spin-control" class="spin">
			<component
				:is="wheelStore.chargeEnabled ? UiHoldButton : UiButton"
				:key="`${wheelStore.tab}:${wheelStore.group?.id ?? ''}`"
				v-bind="spinButtonProps"
				class="spin__button"
				:class="{ 'spin__button--hidden': wheelStore.canSkipAnimation }"
				type="button"
				size="lg"
				icon="refresh-cw"
				variant="primary"
				:disabled="
					sessionStore.isReadOnly ||
					!wheelStore.formatReady ||
					!wheelStore.chargeSettingReady ||
					(wheelStore.chargeEnabled &&
						wheelSound.chargeDurationMs === undefined) ||
					wheelStore.spinning ||
					wheelStore.applying ||
					wheelStore.loading ||
					!!wheelStore.spinReason ||
					!wheelStore.pool.length ||
					gameInProgress
				"
			>
				<span class="spin__label">
					<span :class="{ 'spin__label--hidden': wheelStore.spinning }">{{
						wheelStore.spinReason ?? spinLabel
					}}</span>
					<span :class="{ 'spin__label--hidden': !wheelStore.spinning }">
						Крутится…
					</span>
				</span>
			</component>
			<UiButton
				class="spin__button"
				:class="{ 'spin__button--hidden': !wheelStore.canSkipAnimation }"
				type="button"
				size="lg"
				:disabled="!wheelStore.canSkipAnimation"
				@click="wheelStore.landed()"
			>
				Пропустить
			</UiButton>
		</div>

		<Transition name="result">
			<div v-if="showResult && wheelStore.result" class="result">
				<span class="result__accent"></span>

				<div class="result__head">
					<div
						class="result__name"
						v-bind="trigger(entryCards?.get(wheelStore.result.result.name))"
					>
						{{ wheelStore.result.result.name }}
					</div>
					<div class="result__actions">
						<UiButton
							variant="outline"
							class="result__action"
							:disabled="sessionStore.isReadOnly || wheelStore.applying"
							@click="wheelStore.discardResult()"
						>
							Сбросить
						</UiButton>
						<UiButton
							class="result__action"
							:disabled="
								wheelStore.applying ||
								(sessionStore.isReadOnly && !resultClosed)
							"
							@click="onResultAction"
						>
							{{
								resultClosed
									? 'Показать'
									: wheelStore.resultStartsGame
										? 'Взять игру'
										: 'Применить'
							}}
						</UiButton>
					</div>
				</div>

				<button
					v-if="resultClosed"
					type="button"
					class="result__spoiler"
					aria-label="Показать"
					@click="resultOpen = true"
				>
					<UiIcon name="eye-off" :size="24" />
				</button>
				<div v-else-if="resultHasBody" class="result__body">
					<div v-if="wheelStore.result.result.description" class="result__desc">
						{{ wheelStore.result.result.description }}
					</div>
					<div v-if="resultChanges.length" class="result__changes">
						<UiChange
							v-for="(change, i) in resultChanges"
							:key="i"
							:tone="change.tone"
							v-bind="trigger(change.resource)"
							>{{ change.text }}</UiChange
						>
					</div>
					<div
						v-if="wheelStore.result.result.isManualChange"
						class="result__manual"
					>
						<UiBadge tone="info" dot>Ручное изменение</UiBadge>
						<span>после применения нужно внести ручное изменение</span>
					</div>
				</div>
			</div>
		</Transition>
	</div>

	<UseDialog
		:location="pages.wheel.children.result"
		:subject="sessionStore.isReadOnly ? undefined : wheelStore.pendingUse"
		@close="wheelStore.cancelUse()"
		@confirm="wheelStore.confirmUse($event)"
	/>

	<PaymentDialog
		subject="Прокрут"
		:choices="sessionStore.isReadOnly ? null : wheelStore.pendingChoices"
		@close="wheelStore.cancelPayment()"
		@confirm="wheelStore.confirmPayment($event)"
	/>
</template>

<style scoped>
.wheel {
	display: flex;
	flex-direction: column;
	gap: var(--space-4);
}

.strip {
	position: relative;
	display: flex;
	gap: 12px;
	align-items: center;
}

/* the padding keeps the shadow and the bar of a ticket inside the scroll box, the margin takes it back */
.tickets {
	display: flex;
	flex: 1;
	gap: 16px;
	min-width: 0;
	padding: 6px 2px 10px;
	margin: -6px -2px -10px;
	overflow-x: auto;
	scrollbar-width: none;
}

.tickets::-webkit-scrollbar {
	display: none;
}

.ticket {
	position: relative;
	display: flex;
	flex: none;
	width: 264px;
}

.ticket__button {
	position: relative;
	display: flex;
	flex: 1;
	flex-direction: column;
	gap: 6px;
	min-width: 0;
	padding: 14px 16px;
	font: inherit;
	color: inherit;
	text-align: left;
	cursor: pointer;
	background: var(--surface-card);
	border: 1.5px solid var(--border-subtle);
	border-radius: var(--radius-lg);
	box-shadow: var(--shadow-1);
}

.ticket__button:disabled {
	cursor: default;
}

.ticket__button--on {
	border-color: var(--border-strong);
}

.ticket__button--off {
	opacity: 0.5;
}

.ticket__bar {
	position: absolute;
	top: -1.5px;
	left: 16px;
	width: 0;
	height: 4px;
	background: var(--accent);
	border-radius: 0 0 2px 2px;
}

.ticket__button--on .ticket__bar {
	width: 40px;
}

/* Reserve two lines so the price and stats align across tickets. */
.ticket__name {
	display: -webkit-box;
	height: calc(2 * var(--fs-14) * var(--lh-snug));
	overflow: hidden;
	font: 700 var(--fs-14) / var(--lh-snug) var(--font-display);
	letter-spacing: var(--tracking-display);
	text-transform: uppercase;
	color: var(--text-strong);
	-webkit-line-clamp: 2;
	-webkit-box-orient: vertical;
}

/* the room on the right is for the link of the wishlist */
.ticket__name--link {
	padding-right: 36px;
}

/* one row whatever the cost: the first item and the count of the rest */
.ticket__cost {
	display: flex;
	gap: 6px;
	align-items: center;
	min-width: 0;
}

.ticket__pill {
	min-width: 0;
	max-width: 100%;
}

.ticket__ellipsis {
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.ticket__more {
	flex: none;
}

.ticket__stats {
	display: grid;
	grid-template-columns: repeat(2, minmax(0, 1fr));
	gap: var(--space-2);
	margin-top: var(--space-1);
	padding-top: var(--space-2);
	border-top: 1px solid var(--border-subtle);
}

.ticket__stat {
	display: grid;
	grid-template-columns: minmax(0, 1fr);
}

.ticket__value {
	overflow: hidden;
	color: var(--text-strong);
	font: var(--type-h3);
	font-variant-numeric: tabular-nums;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.ticket__label {
	color: var(--text-muted);
	font: var(--type-caption);
}

.ticket__accessible {
	position: absolute;
	width: 1px;
	height: 1px;
	overflow: hidden;
	clip-path: inset(50%);
	white-space: nowrap;
}

.ticket__link {
	position: absolute;
	top: 10px;
	right: 12px;
	display: flex;
	align-items: center;
	justify-content: center;
	box-sizing: border-box;
	width: 28px;
	height: 28px;
	color: var(--text-muted);
	border: 1.5px solid var(--border-default);
	border-radius: var(--radius-sm);
}

.ticket__link:hover {
	color: var(--text-strong);
	border-color: var(--border-strong);
}

.spin {
	display: grid;
	justify-content: center;
}

.spin__button {
	grid-area: 1 / 1;
}

.spin__button--hidden {
	visibility: hidden;
}

.spin__label {
	display: inline-grid;
	place-items: center;
}

.spin__label > span {
	grid-area: 1 / 1;
}

.spin__label--hidden {
	visibility: hidden;
}

.result {
	position: relative;
	display: flex;
	flex-direction: column;
	gap: 12px;
	padding: 20px;
	background: var(--surface-card);
	border: 1px solid var(--border-subtle);
	border-radius: var(--radius-lg);
	box-shadow: var(--shadow-1);
}

.result__accent {
	position: absolute;
	top: 0;
	left: 20px;
	width: 40px;
	height: 4px;
	background: var(--accent);
	border-radius: 0 0 2px 2px;
}

/* the buttons stand opposite the name and never move when the body opens */
.result__head {
	display: flex;
	gap: 24px;
	align-items: center;
}

.result__name {
	flex: 1;
	min-width: 0;
	font: var(--type-h3);
	letter-spacing: var(--tracking-display);
	text-transform: uppercase;
	color: var(--text-strong);
}

.result__actions {
	display: flex;
	flex: none;
	align-items: center;
	gap: 8px;
}

/* both buttons share one width, whatever the label */
.result__action {
	width: 136px;
}

.result__body {
	display: flex;
	flex-direction: column;
	gap: 8px;
	min-width: 0;
}

/* one plate for every entry: neither its size nor its colour tells what is under it */
.result__spoiler {
	display: flex;
	align-items: center;
	justify-content: center;
	height: 64px;
	padding: 0;
	color: var(--text-subtle);
	cursor: pointer;
	background: var(--surface-sunken);
	border: none;
	border-radius: var(--radius-md);
}

.result__spoiler:hover {
	color: var(--text-muted);
}

.result__desc {
	font: var(--type-body-sm);
	color: var(--text-body);
}

.result__changes {
	display: flex;
	flex-wrap: wrap;
	gap: 6px;
}

.result__manual {
	display: flex;
	align-items: center;
	gap: 8px;
	font: var(--type-caption);
	color: var(--text-muted);
}

.result-enter-active {
	transition:
		opacity 240ms var(--ease-out),
		transform 320ms var(--ease-out);
}

.result-enter-from {
	opacity: 0;
	transform: translateY(12px);
}
</style>
