<script setup lang="ts">
import {
	choiceRule,
	groupTitle,
	type ActionGroups,
	type Picks,
	type ActionOption,
} from '../utils/applyMode'
import { actionTags } from './catalogTable'
import ChangeList from './ChangeList.vue'
import UiFormSection from './ui/UiFormSection.vue'
import UiBadge from './ui/UiBadge.vue'
import UiCounter from './ui/UiCounter.vue'
import UiPickList from './ui/UiPickList.vue'

const picks = defineModel<Picks>()
const { list, blocked } = defineProps<{
	list: ActionGroups
	blocked?: (option: ActionOption) => boolean
}>()
const title = (i: number) => groupTitle(list.groups, i)
function options(i: number) {
	const group = list.groups[i]
	const result = group.options.map((o, k) => ({
		value: String(k),
		label: o.name || 'Вариант ' + (k + 1),
		disabled: !!blocked?.(o),
		focusableWhenDisabled: !!blocked,
	}))
	if (group.max === 1 && group.min === 0)
		result.push({
			value: 'none',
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
	<div class="choices" :class="{ reading: !picks }">
		<UiFormSection v-if="list.always.length" title="Выполняется всегда">
			<template v-if="$slots.balance" #aside><slot name="balance" /></template>
			<slot name="rows" :rows="list.always" :control="false"
				><ChangeList :changes="actionTags(list.always)"
			/></slot>
		</UiFormSection>
		<UiFormSection
			v-for="(g, i) in list.groups"
			:key="i"
			class="group"
			:title="title(i) || choiceRule(g)"
		>
			<template v-if="picks || title(i)" #aside>
				<UiCounter
					v-if="picks"
					:value="picks[i]?.filter((v) => v !== 'none').length ?? 0"
					:max="g.max"
					show-meter
					:label="
						title(i) ? title(i) + ', выбрано вариантов' : 'Выбрано вариантов'
					"
				/>
				<UiBadge v-else tone="accent">{{ choiceRule(g) }}</UiBadge>
			</template>
			<template v-if="picks">
				<div v-if="title(i)" class="rule">{{ choiceRule(g) }}</div>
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
							<span v-if="g.options[index].name">{{
								g.options[index].name
							}}</span>
							<slot name="rows" :rows="g.options[index].rows" :control="true"
								><ChangeList
									control
									:changes="actionTags(g.options[index].rows)"
							/></slot>
						</span>
					</template>
				</UiPickList>
			</template>
			<template v-else>
				<div v-for="(o, k) in g.options" :key="k" class="summary">
					<span v-if="o.name">{{ o.name }}</span
					><ChangeList :changes="actionTags(o.rows)" />
				</div>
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
.group:not(:first-child) {
	border-top: 1px solid var(--border-subtle);
	padding-top: var(--space-4);
}
.group :deep(.ui-form-section__title) {
	color: var(--text-strong);
	font: 600 var(--fs-16)/1.3 var(--font-body);
	letter-spacing: normal;
	text-transform: none;
	min-width: 0;
	flex: 1 1 120px;
}
.choices :deep(.ui-form-section__head) {
	flex-wrap: wrap;
}
.choices :deep(.ui-form-section__aside) {
	max-width: 100%;
}
.choices :deep(.ui-badge) {
	white-space: normal;
	height: auto;
	min-height: 22px;
	line-height: 1.3;
}
.rule {
	color: var(--text-muted);
	font: var(--type-body-sm);
	margin-top: -6px;
}
.group :deep(.ui-pick-list__row) {
	align-items: flex-start;
	padding-block: var(--space-2);
	text-align: left;
}
.group :deep(.ui-pick-list__mark) {
	margin-top: 2px;
}
.group :deep(.ui-pick-list__label) {
	flex: 1;
}
.bundle {
	gap: var(--space-1);
	font: var(--form-control-font);
}
.summary {
	display: flex;
	align-items: center;
	justify-content: space-between;
	flex-wrap: wrap;
	gap: var(--space-2);
	font: var(--form-control-font);
}
.reading {
	gap: var(--space-3);
}
.reading .group:not(:first-child) {
	padding-top: var(--space-3);
}
</style>
