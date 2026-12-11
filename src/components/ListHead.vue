<script setup lang="ts">
import UiButton from './ui/UiButton.vue'
import UiTableHeader from './ui/UiTableHeader.vue'
import { locationTitle, type InterfaceLocation } from '../interface/locations'

type Props = {
	location: InterfaceLocation
	count: number
	/** a list whose entries are not added on this screen has no «Добавить» */
	noAdd?: boolean
	addLabel?: string
	addDisabledReason?: string
}

const { noAdd, addLabel = 'Добавить' } = defineProps<Props>()

const emit = defineEmits<{ add: [] }>()
</script>

<template>
	<UiTableHeader :title="locationTitle(location)" :count heading="h1" flush>
		<template v-if="!noAdd" #actions>
			<UiButton
				icon="plus"
				:disabled="!!addDisabledReason"
				:title="addDisabledReason"
				@click="emit('add')"
				>{{ addLabel }}</UiButton
			>
		</template>
	</UiTableHeader>
</template>
