<script setup lang="ts">
import UiButton from './ui/UiButton.vue'
import UiCountBadge from './ui/UiCountBadge.vue'
import UiPageTitle from './ui/UiPageTitle.vue'
import type { InterfaceLocation } from '../interface/locations'

type Props = {
	location: InterfaceLocation
	/** how many entries there are, shown as a chip after the title; a screen whose filters show the counts leaves it out */
	count?: number
	/** a list whose entries are not added on this screen has no «Добавить» */
	noAdd?: boolean
	addLabel?: string
	addDisabledReason?: string
}

const { noAdd, addLabel = 'Добавить' } = defineProps<Props>()

const emit = defineEmits<{ add: [] }>()
</script>

<template>
	<div class="list-head">
		<UiPageTitle :location />
		<UiCountBadge v-if="count !== undefined" :value="count" />
		<div class="list-head__spacer"></div>
		<UiButton
			v-if="!noAdd"
			icon="plus"
			:disabled="!!addDisabledReason"
			:title="addDisabledReason"
			@click="emit('add')"
			>{{ addLabel }}</UiButton
		>
	</div>
</template>

<style scoped>
.list-head {
	display: flex;
	flex-shrink: 0;
	align-items: center;
	gap: 12px;
	height: var(--table-title-height);
}

.list-head__spacer {
	flex: 1;
}
</style>
