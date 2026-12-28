<script setup lang="ts">
defineProps<{ src: string; name: string }>()
</script>
<template>
	<img class="avatar-preview" :src :alt="`Аватар ${name}`" />
</template>
<style scoped>
.avatar-preview {
	display: block;
	width: 226px;
	max-width: 100%;
	aspect-ratio: auto 226 / 224;
	margin-inline: auto;
	max-height: 224px;
	border-radius: var(--radius-sm);
	object-fit: contain;
}
</style>
