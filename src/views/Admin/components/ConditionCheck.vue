<script setup lang="ts">
import { useResourceCard } from '../../../composables/useResourceCard'
import { computed } from 'vue'
import type { Condition } from '../../../api-facade/contracts'
import UiBadge from '../../../components/ui/UiBadge.vue'
import { useResourcesStore } from '../../../stores/resourcesStore'
import { conditionComparisons } from '../../../utils/condition'

const { preview } = useResourceCard()

const { condition } = defineProps<{ condition?: Condition }>()
const resources = useResourcesStore()
const point = computed(() =>
	resources.pointTypes.find((p) => p.id === condition?.pointTypeId),
)
</script>
<template>
	<div
		role="cell"
		class="table-cell-list"
		:tabindex="point ? 0 : undefined"
		v-bind="preview(point && { kind: 'points', id: point.id })"
	>
		<span data-card-label>{{ point?.name ?? 'Тип очков удалён' }}</span>
		<UiBadge v-if="point?.isShared" tone="info">Общие очки</UiBadge>
	</div>
	<span role="cell" class="num threshold">
		<template v-if="condition">
			<span :title="conditionComparisons[condition.comparison].label">{{
				conditionComparisons[condition.comparison].symbol
			}}</span>
			<span>{{ condition.threshold.toLocaleString('ru-RU') }}</span>
		</template>
		<template v-else>—</template>
	</span>
</template>
<style scoped>
.threshold {
	display: flex;
	justify-content: flex-end;
	align-items: center;
	gap: 8px;
}
.threshold span:first-child {
	color: var(--text-muted);
}
</style>
