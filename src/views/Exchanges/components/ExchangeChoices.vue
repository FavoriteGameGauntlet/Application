<script setup lang="ts">
import { useResourcesStore } from '../../../stores/resourcesStore'
import { computed } from 'vue'
import { useResourceCard } from '../../../composables/useResourceCard'
import ActionChoices from '../../../components/ActionChoices.vue'
import UiChange from '../../../components/ui/UiChange.vue'
import UiFormSection from '../../../components/ui/UiFormSection.vue'
import ExchangeBalance from './ExchangeBalance.vue'
import { confirmationRows, type ExchangeSide } from '../exchange'

const { sides, manual } = defineProps<{
	sides: ExchangeSide[]
	manual: boolean
}>()
const { preview } = useResourceCard()
const resources = useResourcesStore()
const totals = computed(() => {
	if (sides.some((side) => side.applied.value.some((row) => row.unavailable)))
		return []
	const rows = confirmationRows(sides)
	const lines = new Map<string, (typeof rows)[number]>()
	for (const row of rows) {
		if (row.was == null) continue
		const key = row.entry.resourceType + ':' + row.entry.resourceId
		const name =
			row.entry.resourceType === 'points'
				? (resources.pointTypes.find((t) => t.id === row.entry.resourceId)
						?.name ?? row.name)
				: row.name
		lines.set(key, { ...row, name, was: lines.get(key)?.was ?? row.was })
	}
	return [...lines.values()]
})
</script>
<template>
	<div class="exchange-choices">
		<div class="sides">
			<section v-for="(side, i) in sides" :key="side.label">
				<h3>{{ side.label }}</h3>
				<span v-if="!side.options.value.length" class="empty">{{
					!i ? 'Без оплаты' : manual ? 'Ручное изменение' : 'Без действий'
				}}</span>
				<ActionChoices
					v-else-if="side.chooses"
					:list="side.list"
					v-model="side.picked.value"
					:blocked="side.blocked"
					:reason="side.issue"
				/>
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
			</section>
		</div>
		<UiFormSection
			v-if="sides.some((s) => s.chooses) && totals.length"
			title="Итог"
			class="total"
			aria-live="polite"
		>
			<div class="line" v-for="(row, i) in totals" :key="i">
				<span>{{ row.name }}</span
				><b>{{ row.was }} → {{ row.now }}</b>
			</div>
		</UiFormSection>
	</div>
</template>
<style scoped>
.exchange-choices {
	container-type: inline-size;
	overflow-wrap: anywhere;
}
.sides {
	display: grid;
	grid-template-columns: repeat(2, minmax(0, 1fr));
	gap: var(--space-8);
}
.sides section {
	min-width: 0;
}
h3 {
	font: var(--type-h4);
	color: var(--text-strong);
	margin: 0 0 var(--space-3);
}
.item,
.line {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 4px 12px;
	flex-wrap: wrap;
}
.item {
	min-height: 44px;
	color: var(--text-strong);
}
.total {
	border-top: 1px solid var(--border-subtle);
	padding-top: var(--space-4);
	margin-top: var(--space-5);
}
.empty,
.line {
	color: var(--text-muted);
	font: var(--type-body-sm);
}
.line b {
	font: var(--type-mono);
	color: var(--text-strong);
}
@container (width < 550px) {
	.sides {
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-6);
	}
}
</style>
