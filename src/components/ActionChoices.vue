<script setup lang="ts">
import {
	choiceRule,
	groupTitle,
	type ActionGroups,
	type Picks,
	type ActionOption,
} from '../utils/applyMode'
import type { ResourceActionRow } from '../api-facade/contracts'
import { entryChange, type Change } from '../utils/formatResource'
import ChangeList from './ChangeList.vue'
import UiFormSection from './ui/UiFormSection.vue'
import ActionOptionLine from './ActionOptionLine.vue'
import UiCounter from './ui/UiCounter.vue'
import UiPickList from './ui/UiPickList.vue'

const picks = defineModel<Picks>()
const {
	list,
	blocked,
	reason,
	formatChange = entryChange,
} = defineProps<{
	list: ActionGroups
	formatChange?: (row: ResourceActionRow) => Change
	blocked?: (option: ActionOption) => boolean
	reason?: (option: ActionOption) => string
}>()
const actionTags = (rows: ResourceActionRow[]) =>
	rows.map((row) => formatChange(row))
const title = (i: number) => groupTitle(list.groups, i)
function options(i: number) {
	const group = list.groups[i]
	const result = group.options.map((o, k) => {
		const issue = reason?.(o) ?? ''
		return {
			issue,
			value: String(k),
			label: o.name || 'Вариант ' + (k + 1),
			disabled: !!issue || !!blocked?.(o),
			focusableWhenDisabled: !!issue || !!blocked,
		}
	})
	if (group.max === 1 && group.min === 0)
		result.push({
			value: 'none',
			issue: '',
			label: 'Пропустить группу',
			disabled: false,
			focusableWhenDisabled: false,
		})
	return result
}
function select(i: number, values: string[]) {
	picks.value = { ...picks.value, [i]: values }
}
</script>
<template>
	<div
		class="choices"
		:class="{ reading: !picks, rewards: !!$slots.rows && !picks }"
	>
		<UiFormSection
			v-if="list.always.length"
			:title="$slots.rows && !list.groups.length ? undefined : 'Всегда'"
		>
			<slot name="rows" :rows="list.always" title=""
				><ChangeList :changes="actionTags(list.always)" /></slot
		></UiFormSection>
		<UiFormSection
			v-for="(g, i) in list.groups"
			:key="i"
			class="group"
			:class="{ unnamed: !title(i) }"
			:title="title(i) || choiceRule(g)"
		>
			<template v-if="picks" #aside>
				<UiCounter
					:value="picks[i]?.filter((v) => v !== 'none').length ?? 0"
					:max="g.max"
					:label="
						title(i) ? title(i) + ', выбрано вариантов' : 'Выбрано вариантов'
					"
				/>
			</template>
			<div v-if="title(i)" class="rule">{{ choiceRule(g) }}</div>
			<template v-if="picks">
				<UiPickList
					:model-value="picks[i] ?? []"
					@update:model-value="select(i, $event)"
					:options="options(i)"
					:label="title(i) || choiceRule(g)"
					:limit="g.max"
					arrow-navigation
				>
					<template #choice="{ option, index }">
						<span v-if="!g.options[index]">{{ option.label }}</span>
						<span v-else class="bundle">
							<ActionOptionLine
								:name="g.options[index].name"
								:changes="actionTags(g.options[index].rows)"
								control
							/>
							<span v-if="option.issue" class="issue">{{ option.issue }}</span>
						</span>
					</template>
				</UiPickList>
			</template>
			<template v-else-if="$slots.rows">
				<slot
					v-for="(o, k) in g.options"
					:key="k"
					name="rows"
					:rows="o.rows"
					:title="o.name.trim() || 'Вариант ' + (k + 1)"
				/>
			</template>
			<template v-else>
				<ActionOptionLine
					v-for="(o, k) in g.options"
					:key="k"
					:name="o.name"
					:changes="actionTags(o.rows)"
				/>
			</template>
		</UiFormSection>
	</div>
</template>
<style scoped>
.choices,
.bundle {
	display: flex;
	flex-direction: column;
	min-width: 0;
	gap: var(--space-4);
	overflow-wrap: anywhere;
}
.group :deep(.ui-form-section__title) {
	min-width: 0;
	line-height: 1.35;
	overflow-wrap: anywhere;
}
.choices :deep(.ui-form-section__head) {
	align-items: baseline;
}
.rule {
	color: var(--text-muted);
	font: var(--type-body-sm);
	margin-top: -6px;
}
.group :deep(.ui-pick-list) {
	margin-inline: 0;
}
.group :deep(.ui-pick-list__row) {
	padding: 7px 8px;
	min-width: 0;
}
.group :deep(.ui-pick-list__label) {
	flex: 1;
}
.bundle {
	gap: 4px;
}
.issue {
	color: var(--danger-text);
	font: var(--type-body-sm);
}
.group :deep(.ui-pick-list__row:has(.issue) .ui-pick-list__label) {
	opacity: 1;
}
.group :deep(.ui-pick-list__row:has(.issue) .option-line) {
	opacity: 0.54;
}
.reading {
	gap: var(--space-3);
}
.rewards {
	gap: var(--space-5);
}
.rewards :deep(.ui-form-section) {
	display: grid;
	grid-template-columns: fit-content(34%) minmax(0, 1fr);
	gap: var(--space-2) var(--space-4);
}
.rewards :deep(.ui-form-section__head),
.rewards .rule {
	grid-column: 1/-1;
	min-height: 0;
}
.rewards :deep(.ui-form-section__title) {
	font: var(--fw-semibold) var(--fs-16)/1.3 var(--font-body);
	text-transform: none;
	letter-spacing: normal;
	color: var(--text-strong);
}
.rewards .unnamed :deep(.ui-form-section__title),
.rewards .rule {
	font: var(--type-body-sm);
	font-weight: var(--fw-medium);
	color: var(--text-muted);
}
.rewards .rule {
	margin-top: calc(-1 * var(--space-1));
}
@container (max-width:460px) {
	.rewards :deep(.ui-form-section) {
		grid-template-columns: minmax(0, 1fr);
	}
}
</style>
