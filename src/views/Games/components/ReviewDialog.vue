<script setup lang="ts">
import { useResourceCard } from '../../../composables/useResourceCard'
import { computed, ref, watch } from 'vue'
import type { GameHistoryEntry } from '../../../api-facade/contracts'
import FormDialog from '../../../components/FormDialog.vue'
import type { FormSection, FormValues } from '../../../components/formDialog'
import UiButton from '../../../components/ui/UiButton.vue'
import UiDialog from '../../../components/ui/UiDialog.vue'
import UiRating from '../../../components/ui/UiRating.vue'
import UiUserAvatar from '../../../components/ui/UiUserAvatar.vue'
import { useCompletedStore } from '../../../stores/completedStore'
import { useMembersStore } from '../../../stores/membersStore'
import { useParametersStore } from '../../../stores/parametersStore'
import { useSessionStore } from '../../../stores/sessionStore'
import { formatDuration, formatPeriod } from '../../../utils/format'
import { commentMaxLength } from '../../../utils/textInput'
import { interfacePages as pages } from '../../../interface/application'

type Props = {
	game?: GameHistoryEntry
	/** whose game it is */
	login: string
	/** the game of the current user, so the review can be edited */
	own?: boolean
	startEditing?: boolean
}

const { previewPlayer, trigger } = useResourceCard()
const { game, login, own, startEditing } = defineProps<Props>()

const emit = defineEmits<{ close: [] }>()

const completedStore = useCompletedStore()
const membersStore = useMembersStore()
const parametersStore = useParametersStore()

const editing = ref(false)
const sessionStore = useSessionStore()
const canEdit = computed(() => own && !sessionStore.isReadOnly)

watch(canEdit, (allowed) => {
	if (!allowed && editing.value) {
		editing.value = false
		if (!game?.rating) emit('close')
	}
})

watch(
	() => game,
	() => {
		editing.value = !!game && !!startEditing && !!canEdit.value
	},
)

/** admins see every review; the members only when the party lets them */
const title = computed(() =>
	parametersStore.isOn('GameReviewsVisibleToMembers')
		? 'Отзыв для всей партии'
		: 'Отзыв для админов',
)

/** «Hades», «Твоя игра», «24 ч 10 м», «03.11 → 09.11»: a line each */
const subtitle = computed(() =>
	game
		? [
				{ text: game.name },
				{
					text: own ? 'Твоя игра' : membersStore.nameOf(login),
					player: own ? undefined : login,
				},
				{ text: formatDuration(game.timeSpent) },
				{ text: formatPeriod(game.startedDate, game.endedDate) },
			]
		: [],
)

const sections: FormSection[] = [
	{
		fields: [
			{ key: 'rating', label: 'Оценка', type: 'rating', required: 'оценку' },
			{
				key: 'comment',
				label: 'Отзыв',
				type: 'area',
				maxLength: commentMaxLength,
			},
		],
	},
]

/** 0 stays an empty string, so the form asks for the mark */
const initial = computed<FormValues>(() => ({
	rating: game?.rating ? String(game.rating) : '',
	comment: game?.reviewComment ?? '',
}))

/** back to the review it was opened on; opened straight in editing, there is none to go back to */
const cancelEdit = () => {
	if (startEditing) emit('close')
	else editing.value = false
}

const onSave = async (values: FormValues) => {
	const target = game

	if (!target || !canEdit.value) return

	emit('close')
	await completedStore.saveReview(target, {
		rating: Number(values.rating),
		reviewComment: (values.comment as string).trim(),
	})
}

// an admin may have changed who sees the reviews since the last read
</script>

<template>
	<FormDialog
		:location="pages.games.children.completed.children.review"
		:open="!!game && editing"
		:title
		:subtitle="subtitle.map((line) => line.text)"
		:sections
		:initial
		:width="480"
		@close="cancelEdit"
		@save="onSave"
	/>

	<UiDialog
		:location="pages.games.children.completed.children.review"
		:open="!!game && !editing"
		:title
		:width="480"
		@close="emit('close')"
	>
		<template v-if="game" #subtitle>
			<div v-for="(line, i) in subtitle" :key="i">
				<span
					v-if="line.player"
					v-bind="trigger({ kind: 'player', login: line.player })"
					>{{ line.text }}</span
				>
				<template v-else>{{ line.text }}</template>
			</div>
		</template>
		<template #lead>
			<UiUserAvatar
				title=""
				v-bind="previewPlayer(login)"
				:name="membersStore.nameOf(login)"
				:color="membersStore.colorOf(login)"
				:src="membersStore.avatarOf(login)"
				:size="36"
			/>
		</template>

		<div v-if="game" class="view">
			<UiRating v-if="game.rating" :model-value="game.rating" readonly />
			<span v-else class="view__empty">Без оценки</span>

			<p class="view__review">
				{{ game.reviewComment || 'Отзыв не написан.' }}
			</p>
		</div>

		<template v-if="canEdit" #footer>
			<UiButton variant="outline" icon="pencil" @click="editing = true"
				>Изменить</UiButton
			>
		</template>
	</UiDialog>
</template>

<style scoped>
.view {
	display: flex;
	flex-direction: column;
	gap: 16px;
}

.view__empty {
	font: 500 15px / 1.45 var(--font-display);
	color: var(--text-subtle);
}

.view__review {
	margin: 0;
	font: var(--type-body);
	color: var(--text-body);
	text-wrap: pretty;
}
</style>
