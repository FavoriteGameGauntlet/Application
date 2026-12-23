<script setup lang="ts">
import { useResourcesStore } from '../stores/resourcesStore'
import { computed } from 'vue'
import { useResourceCard } from '../composables/useResourceCard'
import type { Change } from '../utils/formatResource'
import ChangeList from './ChangeList.vue'
import UiChange from './ui/UiChange.vue'

const { name, changes, control } = defineProps<{
	name: string
	changes: Change[]
	control?: boolean
}>()
const resources = useResourcesStore()
const { trigger, preview } = useResourceCard()
const simple = computed(() =>
	!name &&
	changes.length === 1 &&
	!changes[0].chosen &&
	changes[0].amount != null
		? changes[0]
		: undefined,
)
const title = computed(() => {
	const ref = simple.value?.resource
	return ref?.kind === 'points'
		? (resources.pointTypes.find((t) => t.id === ref.id)?.name ??
				simple.value?.text)
		: simple.value?.text
})
</script>
<template>
	<span class="option-line">
		<template v-if="simple">
			<span
				v-bind="control ? preview(simple.resource) : trigger(simple.resource)"
				data-card-anchor
				><span data-card-label>{{ title }}</span></span
			>
			<UiChange :change="simple.amount!" />
		</template>
		<template v-else>
			<span v-if="name">{{ name }}</span>
			<ChangeList :changes :control />
		</template>
	</span>
</template>
<style scoped>
.option-line {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 6px 12px;
	flex-wrap: wrap;
	min-width: 0;
	font: var(--form-control-font);
	color: var(--text-strong);
	overflow-wrap: anywhere;
}
.option-line > span {
	min-width: 0;
	max-width: 100%;
}
</style>
