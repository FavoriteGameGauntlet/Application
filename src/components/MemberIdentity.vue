<script setup lang="ts">
import AvatarPreview from './AvatarPreview.vue'
import { computed, ref } from 'vue'
import type { Member } from '../api-facade/contracts'
import UiUserAvatar from './ui/UiUserAvatar.vue'

const { member, preview } = defineProps<{
	preview?: boolean
	member: Pick<Member, 'displayName' | 'user'>
}>()
const failedSrc = ref<string>()
const previewSrc = computed(() =>
	preview && member.user.avatarUrl !== failedSrc.value
		? member.user.avatarUrl
		: undefined,
)
const name = computed(() => member.displayName ?? member.user.login)
</script>

<template>
	<span class="user" :class="{ preview }">
		<span v-if="previewSrc" class="user__preview">
			<AvatarPreview
				:src="previewSrc"
				:name
				@error="failedSrc = previewSrc ?? undefined"
			/>
		</span>
		<UiUserAvatar
			v-else
			title=""
			:name
			:color="member.user.color"
			:src="preview ? null : member.user.avatarUrl"
			:size="28"
		/>
		<span class="user__text">
			<span class="user__line">
				<span class="user__name" data-card-label>{{ name }}</span>
				<slot />
			</span>
			<span v-if="member.displayName" class="user__login">{{
				member.user.login
			}}</span>
		</span>
		<slot name="aside" />
	</span>
</template>

<style scoped>
.user {
	display: flex;
	align-items: center;
	gap: 10px;
	min-width: 0;
}

.user__text {
	display: flex;
	flex-direction: column;
	gap: 3px;
	min-width: 0;
}

.user__line {
	display: flex;
	align-items: center;
	gap: 8px;
	min-width: 0;
}

.user__name {
	overflow: hidden;
	font: 600 15px / 1.35 var(--font-body);
	color: var(--text-strong);
	text-overflow: ellipsis;
	white-space: nowrap;
}

.user__login {
	overflow: hidden;
	font: var(--type-caption);
	color: var(--text-muted);
	text-overflow: ellipsis;
	white-space: nowrap;
}
.preview {
	flex-wrap: wrap;
	gap: var(--space-3);
}
.user__preview {
	flex-basis: 100%;
	min-width: 0;
}
.preview .user__text {
	flex: 1;
}
.preview .user__name,
.preview .user__login {
	white-space: normal;
	overflow-wrap: anywhere;
}
</style>
