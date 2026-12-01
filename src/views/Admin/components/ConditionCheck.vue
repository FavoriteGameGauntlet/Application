<script setup lang="ts">
import type { Condition } from '../../../api-facade/contracts'
import UiBadge from '../../../components/ui/UiBadge.vue'
import { useResourcesStore } from '../../../stores/resourcesStore'
import { conditionComparisons } from '../../../utils/condition'

const { condition } = defineProps<{ condition: Condition }>()
const resources = useResourcesStore()
</script>

<template>
	<div class="condition-check">
		<span>{{
			resources.pointTypes.find((p) => p.id === condition.pointTypeId)?.name ??
			'Тип очков удалён'
		}}</span>
		<UiBadge
			v-if="
				resources.pointTypes.find((p) => p.id === condition.pointTypeId)
					?.isShared
			"
			tone="info"
			>Общие очки</UiBadge
		>
		<span
			class="condition-check__comparison"
			:aria-label="`${conditionComparisons[condition.comparison].label} ${condition.threshold}`"
		>
			<span class="condition-check__sign">{{
				conditionComparisons[condition.comparison].symbol
			}}</span>
			{{ condition.threshold.toLocaleString('ru-RU') }}
		</span>
	</div>
</template>

<style scoped>
.condition-check {
	display: flex;
	flex-direction: column;
	align-items: flex-start;
	gap: 6px;
	font: var(--type-body-sm);
	color: var(--text-body);
}

.condition-check__comparison {
	display: flex;
	align-items: center;
	gap: 8px;
	font: var(--type-mono);
	color: var(--text-strong);
}

.condition-check__sign {
	padding: 2px 8px;
	background: var(--surface-sunken);
	border-radius: var(--radius-sm);
}
</style>
