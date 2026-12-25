<script lang="ts">
import type { Perk } from '../api-facade/contracts'
import type { Change } from '../utils/formatResource'

export type ResourceRowContent = {
	name: string
	perkKind?: Perk['kind']
	brief?: Change & { more?: number }
	count?: { value: number; title?: string }
	balance?: number | null
	expanded?: boolean
	meters?: { id: number; max: number; value: number; label: string }[]
	unlimited?: boolean
	facts?: { text: string; icon?: string; label?: string; skip?: boolean }[]
}
</script>

<script setup lang="ts">
import { computed } from 'vue'
import type { CardTrigger } from '../composables/useResourceCard'
import { formatPointValue } from '../utils/format'
import { quantity } from '../utils/quantity'
import UiChange from './ui/UiChange.vue'
import UiBadge from './ui/UiBadge.vue'
import UiCounter from './ui/UiCounter.vue'
import UiIcon from './ui/UiIcon.vue'

const { content, card } = defineProps<{
	content: ResourceRowContent
	card?: CardTrigger
	perkTypeText?: boolean
}>()
const expandable = computed(() => content.expanded !== undefined)
</script>

<template>
	<component
		:is="card ? 'div' : 'button'"
		:type="card ? undefined : 'button'"
		class="resource-row"
		:class="{
			perk: content.perkKind && perkTypeText,
			expandable,
		}"
	>
		<span class="headline">
			<b>
				<button v-if="expandable" class="stack" type="button" v-bind="card">
					<span data-card-label>{{ content.name }}</span>
				</button>
				<span v-else-if="card" v-bind="card" role="button">{{
					content.name
				}}</span>
				<span v-else data-card-label>{{ content.name }}</span>
			</b>
			<span
				v-if="content.perkKind && !perkTypeText"
				class="perk-icon"
				role="img"
				:aria-label="
					content.perkKind === 'active' ? 'Активный перк' : 'Пассивный перк'
				"
			>
				<UiIcon
					v-if="content.perkKind === 'active'"
					name="bolt"
					:size="16"
					color="var(--accent-press)"
				/>
				<UiIcon v-else name="infinity" :size="16" />
			</span>
			<span v-else-if="content.perkKind" class="perk-type">
				{{ content.perkKind === 'active' ? 'Активный' : 'Пассивный'
				}}<span class="perk-unit"> перк</span>
			</span>
			<span v-if="content.count" class="item-count">
				<strong class="quantity" :title="content.count.title"
					>×{{ content.count.value }}</strong
				>
				<UiIcon
					v-if="expandable"
					:name="content.expanded ? 'chevron-up' : 'chevron-down'"
					:size="16"
				/>
			</span>
			<strong
				v-if="content.balance !== undefined"
				:class="{ minus: (content.balance ?? 0) < 0 }"
				>{{
					content.balance === null ? '—' : formatPointValue(content.balance)
				}}</strong
			>
		</span>
		<span v-if="content.brief" class="summary">
			<UiChange
				v-if="content.brief.amount != null"
				:change="content.brief"
				:preview="card ? 'standalone' : 'control'"
			/>
			<template v-else>{{ content.brief.text }}</template>
			<template v-if="content.brief.more"
				>{{ ' '
				}}<span class="more"
					>и ещё {{ quantity(content.brief.more, 'изменение') }}</span
				></template
			>
		</span>
		<span
			v-for="meter in content.meters"
			:key="meter.id"
			class="meter"
			:style="{
				'--counter-width': 'min(152px, calc(' + meter.max + ' * 39px - 3px))',
			}"
		>
			<UiCounter
				show-meter
				:max="meter.max"
				:value="meter.value"
				:label="meter.label"
			/>
		</span>
		<span v-if="content.unlimited" class="meter">Без лимита</span>
		<span
			v-for="(fact, index) in content.facts"
			:key="index"
			class="fact"
			:class="{ condition: fact.icon === 'trigger-group' && !fact.skip }"
			:aria-label="fact.label"
		>
			<UiIcon v-if="fact.icon" :name="fact.icon" :size="15" />
			<span>{{ fact.text }}</span>
			<UiBadge v-if="fact.skip"
				><UiIcon name="trigger-skip" :size="13" />Пропуск</UiBadge
			>
		</span>
	</component>
</template>

<style scoped>
.resource-row {
	position: relative;
	display: grid;
	grid-template-columns: minmax(0, 1fr);
	gap: 5px;
	width: 100%;
	padding: var(--resource-row-padding, 14px 16px 14px 20px);
	text-align: left;
	font: var(--type-body-sm);
	color: var(--text-strong);
	overflow-wrap: anywhere;
}
/* Keep the stack and the resource change as sibling controls. */
.stack {
	font: inherit;
	text-align: inherit;
	cursor: pointer;
	overflow-wrap: anywhere;
}
.stack::after {
	content: '';
	position: absolute;
	inset: 0;
}
/* The masked chevron paints above the stack button's click area. */
.expandable .item-count .ui-icon {
	pointer-events: none;
}
.expandable .ui-change[data-card-source] {
	position: relative;
}
button.resource-row {
	cursor: pointer;
}
.resource-row[aria-pressed] {
	border-top: 1px solid var(--border-subtle);
}
.resource-row + .resource-row:not([aria-pressed])::before {
	content: '';
	position: absolute;
	inset: 0 10px auto;
	height: 1px;
	background: var(--border-subtle);
}
.resource-row[aria-pressed]:hover,
.resource-row[aria-pressed='true'] {
	background: var(--surface-sunken);
}
.resource-row[aria-pressed]:has(.quantity):hover,
.resource-row:has(.quantity)[aria-pressed='true'],
.expandable:hover {
	background: var(--surface-page);
}
.resource-row[aria-pressed='true']::after {
	content: '';
	position: absolute;
	inset: 10px auto 10px 0;
	width: 3px;
	border-radius: 2px;
	background: var(--accent);
}
.resource-row:focus-visible {
	outline: 2px solid var(--accent);
	outline-offset: -2px;
	box-shadow: none;
}
.headline {
	display: flex;
	align-items: baseline;
	justify-content: space-between;
	gap: 8px;
	font: var(--form-control-font);
}
.headline:has(.item-count) {
	align-items: center;
}
.headline b {
	min-width: 0;
	font-weight: var(--fw-semibold);
}
.headline strong {
	flex: none;
	font: var(--type-mono);
	white-space: nowrap;
}
.item-count {
	display: inline-flex;
	flex: none;
	align-items: center;
	gap: var(--space-1);
}
.resource-row:not([aria-pressed]) .item-count {
	display: inline-grid;
	grid-template-columns: max-content var(--space-4);
}
.headline .quantity {
	color: var(--text-strong);
	background: var(--surface-sunken);
	font-weight: var(--fw-bold);
	padding: 2px 7px;
	border-radius: var(--radius-sm);
}
.summary {
	color: var(--text-body);
}
.more {
	font: var(--type-caption);
	white-space: nowrap;
	color: var(--text-muted);
}
.minus {
	color: var(--danger-text);
}
.perk-type,
.fact,
.meter,
.item-count .ui-icon {
	color: var(--text-muted);
	font: var(--type-caption);
}
.perk-icon {
	display: flex;
	align-self: flex-start;
	align-items: center;
	height: 1lh;
	color: var(--text-muted);
}
.perk-type {
	flex: none;
}
.perk-unit {
	display: none;
}
.fact {
	display: flex;
	align-items: center;
	gap: 6px;
}
.fact .ui-icon {
	flex: none;
}
.condition {
	align-items: flex-start;
	text-wrap: balance;
}
.condition .ui-icon {
	margin-top: 2px;
}
.meter {
	display: flex;
	justify-content: flex-end;
}
@container (max-width: 290px) {
	.perk .headline {
		flex-direction: column-reverse;
		align-items: flex-start;
		gap: var(--space-1);
	}
	.perk-type {
		font: var(--type-label);
		letter-spacing: var(--tracking-label);
		text-transform: uppercase;
	}
	.perk-unit {
		display: inline;
	}
}
</style>
