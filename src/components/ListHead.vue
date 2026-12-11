<script setup lang="ts">
import UiButton from './ui/UiButton.vue'
import UiPageTitle from './ui/UiPageTitle.vue'
import UiTableCount from './ui/UiTableCount.vue'
import type { InterfaceLocation } from '../interface/locations'

type Props = {
	location: InterfaceLocation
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
		<UiPageTitle :location>
			<template v-if="count !== undefined" #after>
				<UiTableCount :value="count" />
			</template>
		</UiPageTitle>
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
