<script setup lang="ts">
import { labelledChange } from '../utils/formatResource'
import { groupActions } from '../utils/applyMode'
import ChangeList from './ChangeList.vue'
import CatalogRelations from './CatalogRelations.vue'
import ActionChoices from './ActionChoices.vue'
import { useTriggerNames } from '../composables/useTriggerNames'
import type {
	ResourceActionRow,
	EffectEndProgress,
} from '../api-facade/contracts'
import EffectConditions from './EffectConditions.vue'
import UiChange from './ui/UiChange.vue'
import { computed, defineAsyncComponent, ref, useTemplateRef, watch } from 'vue'
import UiScrollArea from './ui/UiScrollArea.vue'
import UiIcon from './ui/UiIcon.vue'
import {
	recipientOf,
	excludesOwner,
	price,
	wheelFacts,
	catalogSections,
	type Line,
	type CatalogLink,
} from './catalogDetails'
import {
	type CatalogCardEntry,
	type CatalogCardView,
	entryRecipient,
	pointVisibilityBadge,
} from './catalogTable'
import {
	useResourceCard,
	type CardSource,
} from '../composables/useResourceCard'
import CatalogIdentity from './CatalogIdentity.vue'
import { pointVisibility } from './catalogTable'
import { useResourcesStore } from '../stores/resourcesStore'
import UiButton from './ui/UiButton.vue'
import { catalogInterface } from '../interface/application'
import UiBadge from './ui/UiBadge.vue'
import { quantity } from '../utils/quantity'
import { formatPointValue } from '../utils/format'

const ActionPreviewDialog = defineAsyncComponent(
	() => import('./ActionPreviewDialog.vue'),
)
const preview = ref(false)
const {
	view,
	entry,
	query,
	source,
	links,
	incomplete,
	admin,
	previewGroup = true,
} = defineProps<{
	view: CatalogCardView
	entry: CatalogCardEntry
	previewGroup?: boolean
	links?: { title: string; rows: CatalogLink[] }[]
	incomplete?: boolean
	query?: string
	source?: string
	admin?: boolean
	total?: string
	inventoryId?: number
	progress?: EffectEndProgress[]
	user?: string
}>()
const emit = defineEmits<{ retry: [] }>()
const store = useResourcesStore()
const nameOf = useTriggerNames()
const body = useTemplateRef<InstanceType<typeof UiScrollArea>>('body')
const { trigger, close, scrollList } = useResourceCard()
watch([() => query, () => source], () => {
	body.value?.el?.scrollTo(0, 0)
	close()
})
const wheelGroup = computed(() => entry.group)
const outcome = computed(() => wheelGroup.value?.kind === 'changes')
const units = computed(() => {
	const forms = entry.unitForms

	if (!forms) return []

	return [
		{ label: 'Для 1', form: forms.one, example: `+1 ${forms.one}` },
		{ label: 'Для 2–4', form: forms.several, example: `+3 ${forms.several}` },
		{ label: 'Для 5 и больше', form: forms.many, example: `−7 ${forms.many}` },
	]
})
const ability = computed(() => entry.ability)
const facts = computed<
	{ label: string; value: string; resource?: CardSource }[]
>(() => {
	if (entry.unitForms)
		return [
			{ label: 'Старт', value: entry.startValue },
			{ label: 'Минимум', value: entry.minimum },
			{ label: 'Максимум', value: entry.maximum },
		].map(({ label, value }) => ({
			label,
			value: value == null ? 'Без лимита' : formatPointValue(value),
		}))
	const wheelGroup = entry.group
	const ability = entry.ability
	if (wheelGroup) return wheelFacts(wheelGroup, previewGroup)
	if (!ability?.uses) return []
	return [
		{
			label: 'При получении',
			value: quantity(ability.uses.start, 'применение'),
		},
		{ label: 'Максимум', value: quantity(ability.uses.max, 'применение') },
	]
})

function recipients(rows: ResourceActionRow[]) {
	const groups: {
		label: string
		condition?: number
		excluded: boolean
		changes: ResourceActionRow[]
	}[] = []
	for (const row of rows) {
		const label = recipientOf(row),
			condition = row.recipients?.conditionId,
			excluded = excludesOwner(row)
		const last = groups.at(-1)
		if (
			last &&
			last.label === label &&
			last.condition === condition &&
			last.excluded === excluded
		)
			last.changes.push(row)
		else groups.push({ label, condition, excluded, changes: [row] })
	}
	return groups
}
type LineGroup = {
	excludesOwner?: boolean
	label: string
	lines: Line[]
}
const sections = computed(() => {
	if (view === 'wheel' && !outcome.value) return []
	const content = catalogSections(view, entry, nameOf, false)
	return content.flatMap((section) => {
		const { kind } = section
		const wheelActions =
			outcome.value && kind === 'actions' && entry.entries?.length
		const selection =
			section.selection ??
			(wheelActions
				? groupActions(
						entry.entries ?? [],
						entry.applyMode,
						entry.allowActionSkips,
					)
				: undefined)
		const lines = wheelActions ? [] : section.lines
		const note = wheelActions ? undefined : section.note
		const recoveryLines = kind === 'recovery' ? lines : undefined
		const message =
			note ??
			(admin && !selection && kind === 'actions' && lines.length
				? 'Все действия применяются сразу'
				: undefined)
		if (!lines.length && !message && !selection && !section.plan) return []
		const groups: LineGroup[] = []
		for (const line of recoveryLines ? [] : lines) {
			const { row } = line
			const label = line.label && row ? entryRecipient(row) : ''
			let group = groups.at(-1)
			if (
				!group ||
				group.label !== label ||
				group.excludesOwner !== line.excludesOwner
			) {
				group = { label, excludesOwner: line.excludesOwner, lines: [] }
				groups.push(group)
			}
			group.lines.push(line)
		}
		return [
			{
				title:
					kind === 'modifiers' && view === 'perks'
						? 'Пока перк у игрока'
						: section.title,
				groups,
				selection,
				recovery: recoveryLines,
				note: message,

				plan: section.plan,
			},
		]
	})
})
</script>
<template>
	<section
		class="details"
		:class="{ outcome }"
		:aria-label="catalogInterface.card.label"
	>
		<ActionPreviewDialog v-if="preview" :entry @close="preview = false" />
		<UiScrollArea
			ref="body"
			:remember="
				inventoryId !== undefined
					? 'details:' + inventoryId
					: 'card:' + view + ':' + (entry.group?.id ?? '') + ':' + entry.id
			"
			class="body"
			tabindex="0"
			@scroll="scrollList"
		>
			<CatalogIdentity :view :entry
				><UiBadge v-if="entry.deleted" tone="danger">Удалено</UiBadge
				><UiBadge v-if="pointVisibilityBadge(entry)">{{
					pointVisibilityBadge(entry)
				}}</UiBadge>
				<div
					v-if="outcome && entry.entries?.length && $slots.default"
					class="entry-actions"
				>
					<UiButton
						variant="ghost"
						icon="eye"
						type="button"
						@click="preview = true"
						>Предпросмотр</UiButton
					>
					<slot />
				</div>
				<slot v-else />
			</CatalogIdentity>
			<p v-if="entry.description" class="description">
				{{ entry.description }}
			</p>

			<dl v-if="facts.length" class="facts">
				<div v-for="fact in facts" :key="fact.label">
					<dt>{{ fact.label }}</dt>
					<dd v-bind="trigger(fact.resource)">
						{{ fact.value }}
					</dd>
				</div>
			</dl>
			<section v-if="total !== undefined" class="section">
				<h3>{{ view === 'shared' ? 'Баланс' : 'У игроков' }}</h3>
				<strong>{{ total }}</strong>
			</section>
			<template v-if="admin && entry.unitForms">
				<section class="section">
					<h3>Формы единиц</h3>
					<dl class="recovery">
						<div v-for="unit in units" :key="unit.label">
							<dt>{{ unit.label }}</dt>
							<dd>
								{{ unit.form }} <span class="quiet">({{ unit.example }})</span>
							</dd>
						</div>
					</dl>
				</section>
				<section class="section">
					<h3>Кто видит баланс</h3>
					<strong>{{ pointVisibility[entry.visibility ?? 'all'] }}</strong>
				</section>
			</template>
			<section
				v-if="view === 'items' && inventoryId === undefined"
				class="section"
			>
				<h3>Максимум применений</h3>
				<b>{{ entry.usesMax == null ? 'Без лимита' : '×' + entry.usesMax }}</b>
			</section>
			<section v-if="ability && !ability.uses" class="section">
				<h3>Применения</h3>
				<strong>Без лимита</strong>
			</section>
			<section
				v-for="s of sections"
				:key="s.title"
				class="section"
				:class="{ 'section--wide': outcome || s.selection || s.plan }"
			>
				<h3 v-if="!s.plan">{{ s.title }}</h3>
				<EffectConditions v-if="s.plan" :plan="s.plan" :progress :user />
				<dl v-else-if="s.recovery" class="recovery">
					<div v-for="(line, i) in s.recovery" :key="i">
						<dt
							v-bind="trigger(line.resource)"
							:class="{ 'with-icon': line.icon }"
						>
							<UiIcon
								v-if="line.icon"
								:name="line.icon"
								:size="16"
								first-line
							/>{{ line.label }}
						</dt>
						<dd>
							<UiChange
								v-if="line.amount != null"
								:change="line"
								preview="passive"
							/><template v-else>{{ line.text }}</template>
						</dd>
					</div>
				</dl>
				<div v-else-if="outcome && !s.selection" class="reward">
					<template v-for="(group, i) in s.groups" :key="i"
						><strong v-for="(line, j) in group.lines" :key="j">{{
							line.text
						}}</strong></template
					>
				</div>
				<div v-else class="groups">
					<ActionChoices v-if="s.selection" :list="s.selection">
						<template v-if="outcome" #rows="{ rows, title }">
							<div class="reward">
								<strong v-if="title">{{ title }}</strong>
								<div class="recipients">
									<div
										v-for="(group, k) in recipients(rows)"
										:key="k"
										class="recipient"
									>
										<span
											>{{ group.label
											}}<small v-if="group.excluded"
												>Кроме владельца</small
											></span
										>
										<ChangeList :changes="group.changes.map(labelledChange)" />
									</div>
								</div></div
						></template>
					</ActionChoices>
					<p v-if="s.note" class="quiet">{{ s.note }}</p>
					<div v-for="(group, i) in s.groups" :key="i" class="changes">
						<span v-if="group.label" class="quiet"
							>{{ group.label
							}}<small v-if="group.excludesOwner">Кроме владельца</small></span
						>
						<div class="values" :class="{ stack: s.note }">
							<template v-for="(line, j) in group.lines" :key="j">
								<UiChange v-if="line.amount != null" :change="line" /><strong
									v-else
									v-bind="trigger(line.resource)"
								>
									{{ line.text }}
								</strong>
								<span
									v-if="(admin || inventoryId !== undefined) && line.hint"
									class="quiet"
									>{{ line.hint }}</span
								>
							</template>
						</div>
					</div>
				</div>
			</section>
			<section v-if="outcome && wheelGroup" class="section price">
				<h3>Цена прокрута</h3>
				<div class="values">
					<strong v-if="!wheelGroup.cost.length">Бесплатно</strong>
					<UiChange
						v-for="(cost, i) in price(wheelGroup, store.pointTypes)"
						:key="i"
						:change="cost"
					/>
				</div>
			</section>
			<section v-if="incomplete && view !== 'wheel'" class="section">
				<h3>Часть связей не загружена</h3>
				<div>
					<UiButton variant="outline" size="sm" @click="emit('retry')"
						>Повторить загрузку</UiButton
					>
				</div>
			</section>
			<CatalogRelations
				v-for="group in links"
				:key="group.title"
				:title="group.title"
				:rows="group.rows"
			/>
			<slot name="inventory" />
		</UiScrollArea>
	</section>
</template>
<style scoped>
.recipients {
	display: grid;
	grid-column: 1/-1;
	grid-template-columns: subgrid;
	row-gap: var(--space-3);
}
.recipient {
	display: grid;
	grid-column: 1/-1;
	grid-template-columns: subgrid;
	align-items: start;
	color: var(--text-muted);
	font: var(--type-body-sm);
}
.recipient + .recipient {
	border-top: 1px solid var(--border-default);
	padding-top: var(--space-3);
}
.recipient > span:first-child {
	padding-top: 2px;
}
.recipient small {
	display: block;
	font: var(--type-caption);
}
@container (max-width: 460px) {
	.recipient {
		row-gap: var(--space-1);
	}
}

.entry-actions {
	display: flex;
	align-items: center;
	gap: var(--space-2);
	flex-wrap: wrap;
}
.reward {
	display: grid;
	grid-column: 1/-1;
	min-width: 0;
	background: var(--surface-page);
	padding: 10px var(--space-4);
	border-radius: var(--radius-md);
	row-gap: 6px;
	overflow-wrap: anywhere;
}
.rewards .reward {
	grid-template-columns: subgrid;
}
.reward strong {
	grid-column: 1/-1;
	font: var(--form-control-font);
	font-weight: var(--fw-semibold);
	text-wrap: pretty;
}
.outcome :deep(.ui-change) {
	font: var(--type-body-sm);
	font-weight: var(--fw-medium);
	line-height: 20px;
	padding: 2px var(--space-2);
}
.outcome :deep(.ui-change:has(> b)) {
	display: inline-grid;
	grid-template-columns: max-content minmax(0, 1fr);
	column-gap: var(--space-1);
	align-items: baseline;
}
.outcome :deep(.ui-change b) {
	font-weight: var(--fw-bold);
	margin-right: 0;
	white-space: nowrap;
}
.outcome .description {
	font-size: 15px;
	margin-top: 10px;
}
.outcome :deep(.kind) {
	font-weight: var(--fw-medium);
}
.outcome .facts {
	display: flex;
	gap: var(--space-2) 0;
	padding: 10px 0;
	margin-top: var(--space-3);
}
.outcome .facts > div {
	display: flex;
	align-items: baseline;
	flex-wrap: wrap;
	gap: var(--space-1) var(--space-2);
	flex: 1 1 175px;
}
.outcome .facts dt,
.outcome .facts dd {
	font: var(--fw-medium) var(--fs-13)/1.4 var(--font-body);
}
.outcome .facts dd {
	font-weight: var(--fw-semibold);
}
.outcome .section > h3 {
	font: var(--fw-bold) var(--fs-18)/1.3 var(--font-body);
}
.outcome .section--wide {
	row-gap: 10px;
}
.outcome .price {
	display: flex;
	align-items: center;
	flex-wrap: wrap;
	gap: var(--space-2) var(--space-4);
}
.price .values {
	gap: var(--space-2);
	min-width: 0;
}
@container (max-width:540px) {
	.reward {
		padding-inline: var(--space-3);
	}
}
.details {
	display: flex;
	flex-direction: column;
	min-width: 0;
	min-height: 0;
	overflow: hidden;
	container-type: inline-size;
}
.body {
	--section-width: clamp(184px, 26%, 218px);
	--section-gap: var(--space-4);
	--section-pad: var(--space-4);
	flex: 1;
	padding: var(--space-5);
	user-select: text;
	font: var(--type-body-sm);
	overflow-wrap: anywhere;
}
h3,
p,
dl,
dd {
	margin: 0;
}

.description {
	margin-top: var(--space-3);
	font: var(--type-body-sm);
	color: var(--text-body);
	text-wrap: pretty;
	white-space: pre-line;
}
h3 {
	font: var(--form-control-font);
	font-weight: var(--fw-bold);
	color: var(--text-strong);
}

.body:focus-visible {
	outline-offset: -3px;
}
header + .section,
.description + .section {
	margin-top: var(--space-4);
}
strong,
dd {
	font-weight: var(--fw-semibold);
	color: var(--text-strong);
}
b {
	font: var(--type-mono);
	font-size: var(--fs-14);
	font-weight: var(--fw-bold);
	color: var(--text-strong);
}
dt,
.quiet,
.ui-icon {
	color: var(--text-muted);
}
.facts {
	display: flex;
	flex-wrap: wrap;
	gap: 12px 0;
	padding: var(--space-3) 0;
	margin: var(--space-4) 0 0;
	background: var(--surface-sunken);
	border-radius: var(--radius-md);
}
.facts > div {
	flex: 1 1 138px;
	grid-template-rows: 1fr auto;
	padding: 0 var(--space-4);
	display: grid;
	gap: var(--space-1);
}
.facts > div + div {
	border-left: 1px solid var(--border-default);
}
.facts dt {
	font: var(--type-caption);
}
.facts dd {
	font: var(--form-control-font);
	font-weight: var(--fw-bold);
	font-variant-numeric: tabular-nums;
}
.section {
	padding: var(--section-pad) 0;
	border-top: 1px solid var(--border-subtle);
	display: grid;
	grid-template-columns: var(--section-width) minmax(0, 1fr);
	gap: 8px var(--section-gap);
	align-items: baseline;
}
.section--wide {
	grid-template-columns: minmax(0, 1fr);
	gap: var(--space-3);
}
.facts + .section {
	border-top: none;
}
.section:last-child {
	padding-bottom: 0;
}
.groups,
.recovery {
	display: grid;
	gap: var(--space-2);
}
.values {
	display: flex;
	align-items: baseline;
	flex-wrap: wrap;
	gap: 6px var(--space-3);
}
.values {
	align-items: center;
	column-gap: var(--space-4);
}
.values strong {
	display: inline-flex;
	align-items: center;
	gap: 6px;
	max-width: 100%;
}
.values .quiet {
	margin-inline: -6px;
}
.values.stack {
	flex-direction: column;
	align-items: flex-start;
}
.groups {
	grid-template-columns: fit-content(42%) minmax(0, 1fr);
	column-gap: var(--space-3);
}
.groups > .choices,
.groups > p,
.changes {
	grid-column: 1/-1;
}
.changes {
	display: grid;
	grid-template-columns: subgrid;
	align-items: baseline;
}
.changes > .values:only-child {
	grid-column: 1/-1;
}

.recovery {
	grid-template-columns: fit-content(58%) minmax(0, 1fr);
	column-gap: var(--space-4);
}
.with-icon {
	display: flex;
	align-items: baseline;
	gap: var(--space-2);
}
.recovery > div {
	display: grid;
	grid-template-columns: subgrid;
	grid-column: 1/-1;
	align-items: baseline;
}
@container (max-width: 540px) {
	.section {
		grid-template-columns: minmax(0, 1fr);
	}
	.section > h3 {
		font-size: var(--fs-16);
	}
	.body {
		--section-pad: var(--space-3);
	}
	.facts > div {
		padding: 0 var(--space-3);
		flex-basis: 120px;
	}
}
@container (max-width: 420px) {
	.facts {
		display: grid;
		gap: var(--space-2);
	}
	.facts > div {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 4px 12px;
	}
	.facts > div + div {
		border: none;
	}
	.recovery {
		column-gap: var(--space-2);
	}
}
@media (max-height: 760px) {
	.body {
		padding-block: 14px;
		--section-pad: var(--space-3);
	}
	.description {
		margin-top: 8px;
	}
	.facts,
	header + .section,
	.description + .section {
		margin-top: 12px;
	}
}
</style>
