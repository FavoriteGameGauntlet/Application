<script setup lang="ts">
defineProps<{ label?: string }>()
</script>
<template>
	<span
		class="attention-dot"
		role="img"
		:aria-label="label || 'Нужно заполнить'"
	></span>
</template>
