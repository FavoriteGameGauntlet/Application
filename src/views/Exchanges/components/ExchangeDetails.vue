<script setup lang="ts">
import { useResourceCard } from '../../../composables/useResourceCard'
import { computed, ref } from 'vue'
import type { ExchangeOffer, ExchangeUse } from '../../../api-facade/contracts'
import PaymentDialog from '../../../components/PaymentDialog.vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiDialog from '../../../components/ui/UiDialog.vue'
import UiPickList from '../../../components/ui/UiPickList.vue'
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
import { paymentCosts, useExchangeSide, confirmationRows } from '../exchange'
import ExchangeBalance from './ExchangeBalance.vue'
import ExchangeLabel from './ExchangeLabel.vue'

const { preview, trigger } = useResourceCard()

const { offer } = defineProps<{ offer: ExchangeOffer }>()
const location = interfacePages.exchanges.children
const session = useSessionStore()
const resources = useResourcesStore()
const exchanges = useExchangesStore()
const toast = useToastStore()
const source = useExchangeSide(
	offer.sourceEntries,
	offer.sourceApplyMode,
	true,
	offer.available,
)
const target = useExchangeSide(
	offer.targetEntries,
	offer.targetApplyMode,
	false,
	offer.available,
)
const sides = [source, target]
const confirming = ref(false)
const busy = ref(false)
const choices = ref<PaymentChoice[] | null>(null)

const canExchange = computed(
	() =>
		offer.available &&
		!session.isReadOnly &&
		sides.every((side) => side.ready.value),
)
const problem = computed(() => {
	if (offer.unavailableReason === 'nothing_to_pick')
		return 'В обмене не из чего выбрать.'
	if (
		offer.unavailableReason === 'insufficient' &&
		!source.options.value.some((o) => o.missing)
	)
		return 'Недостаточно ресурсов'
	return ''
})
const costs = computed(() => paymentCosts(source.selected.value))
const needsPayment = computed(() =>
	costs.value.some((cost) => cost.kind !== 'points'),
)
const rows = computed(() => confirmationRows(sides))

async function execute(payment?: ExchangeUse['payment']) {
	if (!canExchange.value || busy.value) return
	busy.value = true
	try {
		await exchanges.execute(offer, {
			...(source.chooses && {
				sourceEntryIds: source.picked.value.map(Number),
			}),
			...(target.chooses && {
				targetEntryIds: target.picked.value.map(Number),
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
		choices.value = paymentChoices(costs.value, resources.byUser[session.login])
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
			tabindex="0"
			:inert="confirming || !!choices || busy"
		>
			<h2>{{ offer.name }}</h2>
			<p v-if="offer.description" class="description">
				{{ offer.description }}
			</p>
			<div class="sections">
				<section v-for="side in sides" :key="side.label" class="options">
					<span class="label side-head">{{ side.label }}</span>
					<UiScrollArea class="option-scroll">
						<UiPickList
							v-if="side.chooses"
							v-model="side.picked.value"
							:label="side.label"
							:options="side.options.value"
							:limit="side.limit"
						>
							<template #label="{ index }"
								><ExchangeLabel
									v-bind="preview(side.options.value[index].labelResource)"
									:item="side.options.value[index]"
							/></template>
							<template #meta="{ index }"
								><ExchangeBalance :row="side.options.value[index]" in-list
							/></template>
						</UiPickList>
						<template v-else>
							<div
								v-for="(row, index) in side.options.value"
								:key="index"
								class="item"
								v-bind="preview(row.resource)"
								:tabindex="row.resource ? 0 : undefined"
							>
								<strong v-bind="trigger(row.labelResource)" data-card-label
									><ExchangeLabel :item="row"
								/></strong>
								<ExchangeBalance :row />
							</div>
						</template>
					</UiScrollArea>
				</section>
			</div>
		</UiScrollArea>
		<div class="action" :inert="confirming || !!choices">
			<span v-if="problem" class="problem" role="status">{{ problem }}</span>
			<UiButton :disabled="!canExchange || busy" @click="confirming = true"
				>Обменять</UiButton
			>
		</div>
		<UiDialog
			:location="location.exchange"
			:open="confirming"
			:title="needsPayment ? 'Проверь обмен' : undefined"
			:subtitle="offer.name"
			:width="500"
			@close="confirming = false"
		>
			<div class="dialog__table" role="table" aria-label="Итог обмена">
				<div class="dialog__table-row" role="row">
					<span class="label" role="columnheader">Ресурс</span>
					<span class="label dialog__right" role="columnheader">Изменится</span>
					<span class="label dialog__right" role="columnheader">Баланс</span>
				</div>
				<div
					v-for="(row, index) in rows"
					v-bind="preview(row.entry)"
					tabindex="0"
					:key="index"
					class="dialog__table-row"
					role="row"
				>
					<span class="dialog__name" data-card-label role="cell">{{
						row.name
					}}</span>
					<span
						class="dialog__right dialog__delta"
						:class="row.gain ? 'dialog__delta--gain' : 'dialog__delta--loss'"
						role="cell"
						>{{ row.delta }}</span
					>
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
.item strong {
	font: 500 16px/1.45 var(--font-body);
	overflow-wrap: anywhere;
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

.dialog__delta,
.dialog__was {
	font: 500 14px / 1 var(--font-mono);
	font-variant-numeric: tabular-nums;
}

.dialog__delta {
	font-weight: 600;
}

.dialog__delta--gain {
	color: var(--success-text);
}

.dialog__delta--loss {
	color: var(--danger-text);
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
