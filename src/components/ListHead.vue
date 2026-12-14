<script setup lang="ts">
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
	<UiTableHeader
		:title="locationTitle(location)"
		:count
		heading="h1"
		flush
		:add-label="noAdd ? undefined : addLabel"
		:add-disabled-reason="addDisabledReason"
		@add="emit('add')"
	/>
</template>
