<script setup lang="ts">
import { computed, useTemplateRef, watch } from 'vue'
import UiScrollArea from '../../../components/ui/UiScrollArea.vue'
import UiIcon from '../../../components/ui/UiIcon.vue'
import CatalogHoverCard from '../../../components/CatalogHoverCard.vue'
import {
	actions,
	catalogSections,
	type Line,
} from '../../../components/catalogDetails'
import {
	catalogKindLabel,
	entryRecipient,
	pointVisibilityBadge,
} from '../../../components/catalogTable'
import {
	resourceOfEntry,
	useResourceCard,
} from '../../../composables/useResourceCard'
import {
	iconOf,
	related,
	price,
	type Entry,
	type Index,
	type Tab,
} from '../catalog'
import { useResourcesStore } from '../../../stores/resourcesStore'
import type { PerkAbility } from '../../../api-facade/contracts'
import UiButton from '../../../components/ui/UiButton.vue'
import { catalogInterface } from '../../../interface/application'
import UiBadge from '../../../components/ui/UiBadge.vue'
import { quantity } from '../../../utils/quantity'
import { triggerEventText } from '../../../utils/perkTrigger'
import { formatSpanExact, formatPointValue } from '../../../utils/format'

const { view, entry, query, source, index, incomplete } = defineProps<{
	view: Tab
	entry: Entry
	index: Index
	incomplete: boolean
	query: string
	source: string
}>()
const emit = defineEmits<{ retry: [] }>()
const store = useResourcesStore()
const body = useTemplateRef<InstanceType<typeof UiScrollArea>>('body')
const { trigger, card, close, scrollList } = useResourceCard()
watch([() => query, () => source], () => {
	body.value?.el?.scrollTo(0, 0)
	close()
})
const wheelGroup = computed(() => entry.group)
const outcome = computed(() => wheelGroup.value?.kind === 'changes')
const links = computed(() =>
	related(
		entry,
		index.get(entry) ?? [],
		entry.unitForms ? source : undefined,
		query,
	),
)
const ability = computed(() => entry.ability)
const facts = computed(() => {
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
	if (wheelGroup)
		return [
			{ label: 'Группа', value: wheelGroup.name },
			{
				label: 'Повторы',
				value: wheelGroup.noRepeat ? 'Запрещены' : 'Разрешены',
			},
		]
	if (!ability?.uses) return []
	const list = [
		{
			label: 'При получении',
			value: quantity(ability.uses.start, 'применение'),
		},
		{ label: 'Максимум', value: quantity(ability.uses.max, 'применение') },
	]
	if (ability.chargesMax)
		list.push({
			label: 'На применение',
			value: quantity(ability.chargesMax, 'заряд'),
		})
	return list
})

function recovery(ability: PerkAbility) {
	const lines = []
	if (!ability.uses && ability.chargesMax)
		lines.push({
			label: 'На применение',
			text: quantity(ability.chargesMax, 'заряд'),
		})
	for (const t of ability.triggers) {
		const completed =
			t.eventKind === 'game_ended' && t.gameEndState === 'completed'
		lines.push({
			label: completed ? 'За прохождение игры' : triggerEventText(t),
			text: t.action === 'add_charge' ? '+1 заряд' : 'Сброс зарядов',
		})
	}
	if (ability.renewalPeriod)
		lines.push({
			label: 'Полное восстановление',
			text: 'Через ' + formatSpanExact(ability.renewalPeriod),
		})
	return lines
}

type LineGroup = {
	label: string
	lines: (Line & { resource?: ReturnType<typeof resourceOfEntry> })[]
}
const sections = computed(() => {
	if (view === 'wheel' && !outcome.value) return []
	const content =
		view === 'wheel'
			? [actions('Результат', { ...entry, isManualChange: false })]
			: catalogSections(view, entry)
	const hasChosen = entry.entries?.some((row) => row.who === 'chosen')
	return content.flatMap((section) => {
		const { kind, lines, note } = section
		const recoveryLines =
			kind === 'recovery' && entry.ability ? recovery(entry.ability) : undefined
		if (!(recoveryLines ?? lines).length && !note) return []
		const groups: LineGroup[] = []
		for (const line of recoveryLines ? [] : lines) {
			const { row, pointTypeId } = line
			let label = line.label && row ? entryRecipient(row) : ''
			if (outcome.value && row && label)
				label =
					row.who === 'chosen' ? 'Выбранные игроки' : hasChosen ? 'Ты' : ''
			let group = groups.at(-1)
			if (
				!group ||
				group.label !== label ||
				(kind === 'expiry' && !line.icon)
			) {
				group = { label, lines: [] }
				groups.push(group)
			}
			const resource = row
				? resourceOfEntry(row)
				: pointTypeId != null
					? { kind: 'points' as const, id: pointTypeId }
					: undefined
			group.lines.push({ ...line, resource })
		}
		return [
			{
				title:
					kind === 'conditions'
						? 'Условия применения'
						: kind === 'modifiers' && view === 'perks'
							? 'Пока перк у игрока'
							: section.title,
				groups,
				recovery: recoveryLines,
				note:
					outcome.value && note
						? entry.applyMode === 'one'
							? 'Одно действие на выбор'
							: 'Одно или несколько действий на выбор'
						: note,
				conditions: kind === 'conditions',
				alternative:
					kind === 'expiry' && !!entry.duration && !!entry.endCondition,
			},
		]
	})
})
</script>
<template>
	<section class="details" :aria-label="catalogInterface.card.label">
		<UiScrollArea ref="body" class="body" tabindex="0" @scroll="scrollList">
			<header class="identity">
				<span class="symbol"><UiIcon :name="iconOf(view)" :size="21" /></span>
				<div class="intro">
					<div class="kind">
						{{
							view === 'wheel'
								? outcome
									? 'Пункт колеса'
									: 'Игра'
								: catalogKindLabel(view, entry)
						}}
					</div>
					<h2>{{ entry.name }}</h2>
				</div>
				<UiBadge v-if="pointVisibilityBadge(entry)">{{
					pointVisibilityBadge(entry)
				}}</UiBadge>
			</header>
			<p v-if="entry.description" class="description">
				{{ entry.description }}
			</p>

			<dl v-if="facts.length" class="facts">
				<div v-for="fact in facts" :key="fact.label">
					<dt>{{ fact.label }}</dt>
					<dd>{{ fact.value }}</dd>
				</div>
			</dl>
			<section v-if="view === 'items'" class="section">
				<h3>Максимум применений</h3>
				<b>{{ entry.usesMax == null ? 'Без лимита' : '×' + entry.usesMax }}</b>
			</section>
			<section v-if="ability && !ability.uses" class="section">
				<h3>Применения</h3>
				<strong>Без лимита</strong>
			</section>
			<section v-for="s of sections" :key="s.title" class="section">
				<h3>{{ s.title }}</h3>
				<dl v-if="s.recovery" class="recovery">
					<div v-for="(line, i) in s.recovery" :key="i">
						<dt>{{ line.label }}</dt>
						<dd>{{ line.text }}</dd>
					</div>
				</dl>
				<div v-else class="groups">
					<p v-if="s.note" class="quiet">{{ s.note }}</p>
					<div v-for="(group, i) in s.groups" :key="i" class="changes">
						<span v-if="group.label" class="quiet">{{ group.label }}</span>
						<div class="values" :class="{ stack: s.note || s.conditions }">
							<template v-for="(line, j) in group.lines" :key="j">
								<span v-if="s.alternative && line.icon === 'flag'" class="quiet"
									>или</span
								>
								<strong
									v-bind="trigger(line.resource)"
									:class="[line.tone, { 'resource-link': line.resource }]"
								>
									<UiIcon
										v-if="line.icon || s.conditions"
										:name="line.icon || 'check'"
										:size="15"
									/>
									{{ line.text }}
								</strong>
							</template>
						</div>
					</div>
				</div>
			</section>
			<section v-if="outcome && entry.isManualChange" class="section">
				<h3>{{ entry.entries?.length ? 'После применения' : 'Результат' }}</h3>
				<strong>Ручное изменение</strong>
			</section>
			<section v-if="outcome && wheelGroup" class="section">
				<h3>Цена прокрута</h3>
				<div class="values">
					<strong v-if="!wheelGroup.cost.length">Бесплатно</strong>
					<strong
						v-for="(cost, i) in price(wheelGroup, store.pointTypes)"
						:key="i"
						v-bind="trigger(wheelGroup.cost[i])"
						class="resource-link"
						>{{ cost }}</strong
					>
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
			<section
				v-for="group in links"
				:key="group.title"
				class="section related"
			>
				<h3>{{ group.title }}</h3>
				<div class="relations">
					<div v-for="(link, i) in group.rows" :key="i" class="relation">
						<UiIcon :name="iconOf(link.view)" :size="16" />
						<b :class="link.tone">{{ link.value }}</b>
						<div class="source">
							<strong
								v-bind="trigger(link.from)"
								:class="{ 'resource-link': link.from }"
								>{{ link.name }}</strong
							>
							<span class="meta">{{ link.context }}</span>
							<span v-if="link.who" class="meta">{{ link.who }}</span>
							<span v-if="link.note" class="meta">{{ link.note }}</span>
						</div>
					</div>
				</div>
			</section>
		</UiScrollArea>
		<CatalogHoverCard v-if="card" v-bind="card" side="left" />
	</section>
</template>
<style scoped src="../../../styles/resourceLink.css"></style>
<style scoped>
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
.identity {
	display: flex;
	align-items: center;
	gap: var(--space-3);
	flex-wrap: wrap;
}
.intro {
	flex: 1 1 190px;
	min-width: 0;
}
.symbol {
	display: grid;
	place-items: center;
	width: 38px;
	height: 44px;
	flex: none;
	clip-path: var(--hex-clip);
	background: var(--accent);
	color: var(--text-on-accent);
}
.kind {
	font: var(--type-label);
	letter-spacing: var(--tracking-label);
	text-transform: uppercase;
	color: var(--text-muted);
	margin-bottom: var(--space-1);
}
h2,
h3,
p,
dl,
dd {
	margin: 0;
}
h2 {
	font: 700 22px/1.2 var(--font-body);
	color: var(--text-strong);
	text-wrap: balance;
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
.ui-icon,
.meta {
	color: var(--text-muted);
}
.symbol .ui-icon {
	color: inherit;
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
.values,
.source {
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
.related {
	align-items: start;
}
.related > h3 {
	line-height: var(--lh-normal);
}

.recovery {
	grid-template-columns: fit-content(58%) minmax(0, 1fr);
	column-gap: var(--space-4);
}
.recovery > div {
	display: grid;
	grid-template-columns: subgrid;
	grid-column: 1/-1;
	align-items: baseline;
}
.relations {
	display: grid;
	grid-template-columns: 16px max-content minmax(0, 1fr);
	column-gap: 10px;
}
.relation {
	display: grid;
	grid-template-columns: subgrid;
	grid-column: 1/-1;
	align-items: start;
	padding: 9px 0;
}
.relation:first-child {
	padding-top: 0;
}
.relation:last-child {
	padding-bottom: 0;
}
.relation + .relation {
	border-top: 1px solid var(--border-subtle);
}
.relation > .ui-icon {
	margin-top: 2px;
}
.relation > b {
	text-align: right;
}
.source {
	gap: 2px 10px;
}
.meta {
	font: var(--type-caption);
}

.plus {
	color: var(--success-text);
}
.minus {
	color: var(--danger-text);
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
