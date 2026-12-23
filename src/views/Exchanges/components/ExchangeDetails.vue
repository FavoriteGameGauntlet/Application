<script setup lang="ts">
import { useResourceCard } from '../../../composables/useResourceCard'
import { computed, ref } from 'vue'
import type {
	ExchangeOffer,
	ExchangeUse,
	ItemUse,
	ResourceActionRow,
} from '../../../api-facade/contracts'
import UseDialog, {
	type UseSubject,
	type SelectionSummary,
} from '../../../components/UseDialog.vue'
import { needsUseForm } from '../../../utils/itemUse'
import { useManualStore } from '../../../stores/manualStore'
import { useMembersStore } from '../../../stores/membersStore'
import { isTransfer } from '../../../utils/actionKind'
import { changeText, exchangeChange } from '../../../utils/formatResource'
import PaymentDialog from '../../../components/PaymentDialog.vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiDialog from '../../../components/ui/UiDialog.vue'
import ActionChoices from '../../../components/ActionChoices.vue'
import UiScrollArea from '../../../components/ui/UiScrollArea.vue'
import { interfacePages } from '../../../interface/application'
import { useExchangesStore } from '../../../stores/exchangesStore'
import { useResourcesStore } from '../../../stores/resourcesStore'
import { useSessionStore } from '../../../stores/sessionStore'
import { useToastStore } from '../../../stores/toastStore'
import {
	buildPayment,
	paymentChoices,
	type PaymentChoice,
} from '../../../utils/payment'
import {
	paymentCosts,
	isPayment,
	useExchangeSides,
	confirmationRows,
} from '../exchange'
import ExchangeBalance from './ExchangeBalance.vue'
import UiChange from '../../../components/ui/UiChange.vue'

const { preview } = useResourceCard()

const { offer } = defineProps<{ offer: ExchangeOffer }>()
const location = interfacePages.exchanges.children
const session = useSessionStore()
const manual = useManualStore()
const resources = useResourcesStore()
const exchanges = useExchangesStore()
const toast = useToastStore()
const members = useMembersStore()
const { source, target, sides, selected } = useExchangeSides(offer)
const subject = ref<UseSubject>()
const actions = ref<ItemUse>({})
const summaries = ref<SelectionSummary[]>([])
function begin() {
	actions.value = {}
	summaries.value = []
	// Both sides were selected above. The next dialog collects only targets and copies.
	const entries = selected.value
		.filter((e) => !isPayment(e))
		.map((e) => ({ ...e, choice: undefined }))
	if (needsUseForm(entries, session.login, 'all')) {
		subject.value = {
			entries,
			title: offer.name,
			text: '',
			action: 'Продолжить',
			applyMode: 'all',
			conditions: [],
		}
	} else confirming.value = true
}
function onPick(use: ItemUse, selections: SelectionSummary[]) {
	subject.value = undefined
	actions.value = use
	summaries.value = selections
	confirming.value = true
}

function actionName(entry: ResourceActionRow) {
	const selected = summaries.value.filter((s) => s.entryId === entry.entryId)
	const targets = actions.value.targetLogins
		?.map((login) => members.nameOf(login))
		.join(', ')
	if (selected.length) {
		return selected
			.map((s) => {
				const names = s.names.join(', ')
				const owner = members.nameOf(s.owner)
				if (s.receiver)
					return `Передать «${names}» от ${owner} игроку ${members.nameOf(s.receiver)}`
				if (entry.action === 'remove')
					return s.owner === session.login
						? `Удалить «${names}»`
						: `Удалить «${names}» у ${owner}`
				return (
					`Скопировать «${names}» у ${owner}` +
					(entry.target === 'chosen' ? ` для ${targets}` : '')
				)
			})
			.join(', ')
	}
	const change = exchangeChange(entry, resources.pointTypes, targets)
	if (isTransfer(entry)) return change.text
	return (
		changeText({ ...change, chosen: false }) +
		(targets ? ` для ${targets}` : '')
	)
}
const confirming = ref(false)
const busy = ref(false)
const choices = ref<PaymentChoice[] | null>(null)

const canExchange = computed(
	() =>
		offer.available &&
		!session.isReadOnly &&
		(selected.value.length > 0 || offer.isManualChange) &&
		sides.every((side) => side.ready.value),
)
const problem = computed(() => {
	if (
		offer.available &&
		!selected.value.length &&
		!offer.isManualChange &&
		sides.every((side) => side.ready.value)
	)
		return 'Выбери хотя бы одно действие.'
	if (offer.unavailableReason === 'nothing_to_pick')
		return 'В обмене не из чего выбрать.'
	if (
		offer.unavailableReason === 'insufficient' &&
		!sides.some((side) => side.options.value.some((o) => o.missing))
	)
		return 'Недостаточно ресурсов'
	return ''
})
const costs = computed(() => paymentCosts(selected.value))
const needsPayment = computed(() =>
	costs.value.some((cost) => cost.kind !== 'points'),
)
const rows = computed(() => confirmationRows(sides))

async function execute(payment?: ExchangeUse['payment']) {
	if (!canExchange.value || busy.value) return
	busy.value = true
	try {
		const { targetLogins, userItemIds, userPerkIds, userEffectIds } =
			actions.value
		await exchanges.execute(offer, {
			targetLogins,
			userItemIds,
			userPerkIds,
			userEffectIds,
			...(source.chooses && {
				sourceEntryIds: source.ids.value,
			}),
			...(target.chooses && {
				targetEntryIds: target.ids.value,
			}),
			payment,
		})
	} finally {
		busy.value = false
	}
}

async function confirm() {
	if (!canExchange.value || busy.value) return
	if (!needsPayment.value) {
		confirming.value = false
		await execute()
		return
	}
	busy.value = true
	try {
		await resources.loadMine()
		if (!confirming.value) return
		confirming.value = false
		if (!canExchange.value) {
			await exchanges.load()
			return
		}
		choices.value = paymentChoices(
			costs.value,
			resources.byUser[session.login],
			actions.value,
		)
	} catch (e) {
		toast.error(e)
	} finally {
		busy.value = false
	}
}

async function pay(picked: Record<number, number[]>) {
	if (!choices.value) return
	const payment = buildPayment(choices.value, picked)
	choices.value = null
	await execute(payment)
}
</script>
<template>
	<section class="details" :aria-label="location.preview.label">
		<UiScrollArea
			class="body"
			:remember="'offer:' + offer.id"
			tabindex="0"
			:inert="!!subject || confirming || !!choices || busy"
		>
			<h2>{{ offer.name }}</h2>
			<p v-if="offer.description" class="description">
				{{ offer.description }}
			</p>
			<div class="sections">
				<section v-for="side in sides" :key="side.label" class="options">
					<span class="label side-head">{{ side.label }}</span>
					<UiScrollArea
						class="option-scroll"
						:remember="'offer:' + offer.id + ':' + side.label"
					>
						<span v-if="!side.options.value.length" class="description">{{
							side === sides[0]
								? 'Без оплаты'
								: offer.isManualChange
									? 'Ручное изменение'
									: 'Без действий'
						}}</span>
						<ActionChoices
							v-else-if="side.chooses"
							:list="side.list"
							v-model="side.picked.value"
							:blocked="side.blocked"
						>
							<template #rows="{ rows: actionsInOption, control }">
								<span
									v-for="e in actionsInOption"
									:key="e.entryId"
									class="item"
								>
									<UiChange
										:change="side.optionFor(e).change"
										:preview="control ? 'control' : 'standalone'"
									/>
									<ExchangeBalance
										:row="side.optionFor(e)"
										:in-list="control"
									/>
								</span>
							</template>
						</ActionChoices>
						<template v-else>
							<div
								v-for="(row, index) in side.options.value"
								:key="index"
								class="item"
								v-bind="preview(row.resource)"
								:tabindex="row.resource ? 0 : undefined"
							>
								<UiChange
									:preview="row.resource ? 'passive' : 'standalone'"
									:change="row.change"
								/>
								<ExchangeBalance :row />
							</div>
						</template>
					</UiScrollArea>
				</section>
			</div>
		</UiScrollArea>
		<div class="action" :inert="!!subject || confirming || !!choices">
			<span v-if="problem" class="problem" role="status">{{ problem }}</span>
			<UiButton :disabled="!canExchange || busy" @click="begin"
				>Обменять</UiButton
			>
		</div>
		<UseDialog
			:location="location.actions"
			:subject
			:submit-disabled="!canExchange"
			@close="subject = undefined"
			@confirm="onPick"
		/>
		<UiDialog
			:location="location.exchange"
			:open="confirming"
			:title="needsPayment ? 'Проверь обмен' : undefined"
			:subtitle="offer.name"
			:width="500"
			@close="confirming = false"
		>
			<p v-if="offer.isManualChange">
				{{
					manual.canAccess
						? 'После обмена откроется ручное изменение.'
						: 'После обмена участник с правом выдачи сможет внести изменение вручную.'
				}}
			</p>
			<div
				v-if="rows.length"
				class="dialog__table"
				role="table"
				aria-label="Итог обмена"
			>
				<div class="dialog__table-row" role="row">
					<span class="label" role="columnheader">Ресурс</span>
					<span class="label dialog__right" role="columnheader">Изменится</span>
					<span class="label dialog__right" role="columnheader">Баланс</span>
				</div>
				<div
					v-for="(row, index) in rows"
					v-bind="preview(row.resource)"
					:tabindex="row.resource ? 0 : undefined"
					:key="index"
					class="dialog__table-row"
					role="row"
				>
					<span class="dialog__name" data-card-label role="cell">{{
						row.delta == null ? actionName(row.entry) : row.name
					}}</span>
					<span class="dialog__right" role="cell"
						><UiChange v-if="row.delta != null" :change="row.delta"
					/></span>
					<span
						v-if="row.was === undefined"
						class="dialog__right dialog__was"
						role="cell"
						>—</span
					>
					<span v-else class="dialog__right dialog__was" role="cell"
						>{{ row.was }} →
						<span class="dialog__now">{{ row.now }}</span></span
					>
				</div>
			</div>
			<template #footer>
				<UiButton variant="ghost" @click="confirming = false">Отмена</UiButton>
				<UiButton :disabled="busy || !canExchange" @click="confirm">{{
					needsPayment ? 'Выбрать копии' : 'Подтвердить'
				}}</UiButton>
			</template>
		</UiDialog>
		<PaymentDialog
			subject="Обмен"
			:choices="session.isReadOnly ? null : choices"
			@close="choices = null"
			@confirm="pay"
		/>
	</section>
</template>
<style scoped>
.details {
	container-type: inline-size;
	display: flex;
	flex-direction: column;
	min-width: 0;
	min-height: 0;
	overflow: hidden;
}
.body {
	flex: 1;
	padding: var(--space-5);
}
.body:focus-visible {
	outline-offset: -3px;
}
h2 {
	font: 700 22px/1.2 var(--font-body);
	color: var(--text-strong);
	text-wrap: balance;
	overflow-wrap: anywhere;
	margin: 0;
}
.description {
	margin: 6px 0 0;
	font: var(--type-body-sm);
	color: var(--text-body);
	text-wrap: pretty;
	overflow-wrap: anywhere;
	white-space: pre-line;
}
.sections {
	margin-top: var(--space-4);
	display: grid;
	grid-template-columns: repeat(2, minmax(0, 1fr));
	gap: 36px;
}
.options {
	display: flex;
	flex-direction: column;
	gap: 8px;
	min-width: 0;
}
.label {
	font: var(--type-label);
	letter-spacing: var(--tracking-label);
	text-transform: uppercase;
	color: var(--text-muted);
}
.side-head {
	display: flex;
	align-items: center;
	flex: none;
	min-height: 22px;
}
.option-scroll {
	padding-inline: 10px;
	margin-inline: -10px;
}
.item {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 4px 12px;
	min-height: 44px;
	color: var(--text-strong);
	flex-wrap: wrap;
}
.action {
	display: flex;
	justify-content: flex-end;
	padding: 12px var(--space-5);
}
@container (min-width:521px) {
	.body {
		display: flex;
		flex-direction: column;
	}
	.body > h2,
	.body > .description {
		flex: none;
	}
	.sections {
		flex: 1;
		min-height: 144px;
		grid-template-rows: minmax(0, 1fr);
	}
	.options {
		min-height: 0;
	}
	.option-scroll {
		flex: 1;
		scroll-padding-block: 3px;
	}
}
@container (max-width:520px) {
	.sections {
		grid-template-columns: 1fr;
		gap: 16px;
	}
}
@media (max-height: 760px) {
	.body {
		padding-block: 14px 8px;
	}
	.sections {
		margin-top: 12px;
	}
	.action {
		padding-block: 10px;
	}
}
.dialog__table {
	display: grid;
	grid-template-columns: minmax(0, 1fr) auto auto;
}

.dialog__table-row {
	display: grid;
	grid-column: 1 / -1;
	grid-template-columns: subgrid;
	align-items: center;
	min-height: 44px;
}

.dialog__table-row:not(:last-child) {
	border-bottom: 1px solid var(--border-subtle);
}

.dialog__right {
	display: flex;
	justify-self: end;
	padding-left: 16px;
	white-space: nowrap;
}

.dialog__name {
	font-weight: 600;
	overflow-wrap: anywhere;
	color: var(--text-strong);
}

.dialog__was {
	font: 500 14px / 1 var(--font-mono);
	font-variant-numeric: tabular-nums;
}

.dialog__was {
	color: var(--text-muted);
}

.dialog__now {
	margin-left: 6px;
	color: var(--text-strong);
}
.problem {
	color: var(--danger-text);
	font: var(--type-body-sm);
	margin-right: auto;
}
.action {
	align-items: center;
	gap: var(--space-3);
}
</style>
