<script setup lang="ts">
import { useToastStore } from '../stores/toastStore'
import UiToast from './ui/UiToast.vue'

const toastStore = useToastStore()
</script>

<template>
	<div v-if="toastStore.toast" class="toast-host">
		<UiToast v-bind="toastStore.toast" @close="toastStore.close()" />
	</div>
</template>

<style scoped>
.toast-host {
	position: fixed;
	right: 24px;
	bottom: 24px;
	z-index: 200;
}
</style>
