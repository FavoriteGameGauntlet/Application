<script setup lang="ts">
import { useSessionStore } from '../../../stores/sessionStore'
import type { CatalogEntry } from '../../../api-facade/contracts'
import EntryDrawer from '../../../components/CatalogEntryDrawer.vue'
import CatalogEntryCard from '../../../components/CatalogEntryCard.vue'
import type { CatalogView } from '../../../components/catalogTable'
import UiButton from '../../../components/ui/UiButton.vue'
import UiIconButton from '../../../components/ui/UiIconButton.vue'
import { catalogCardInterface } from '../../../interface/application'

type Props = {
	view: CatalogView
	entry: CatalogEntry
}

const sessionStore = useSessionStore()

const { view, entry } = defineProps<Props>()

const emit = defineEmits<{
	close: []
	edit: []
	remove: []
	restore: []
}>()
</script>

<template>
	<EntryDrawer :location="catalogCardInterface" @close="emit('close')">
		<template #toolbar>
			<template v-if="!entry.deleted && !sessionStore.isReadOnly">
				<UiButton
					variant="outline"
					size="sm"
					icon="pencil"
					@click="emit('edit')"
					>Изменить</UiButton
				>
				<UiIconButton
					icon="trash-2"
					size="sm"
					label="Удалить"
					@click="emit('remove')"
				/>
			</template>
			<UiButton
				v-else-if="!sessionStore.isReadOnly"
				variant="outline"
				size="sm"
				icon="rotate-ccw"
				@click="emit('restore')"
				>Вернуть</UiButton
			>
		</template>
		<CatalogEntryCard drawer :key="entry.id" :view :entry />
	</EntryDrawer>
</template>
