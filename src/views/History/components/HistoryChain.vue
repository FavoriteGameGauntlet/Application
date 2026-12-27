<script setup lang="ts">
import { useHistoryChain } from '../../../composables/useHistoryChain'
import UiChange from '../../../components/ui/UiChange.vue'
import {
	useResourceCard,
	historyCard,
} from '../../../composables/useResourceCard'
import { computed, onScopeDispose, ref, watch } from 'vue'
import type { JournalEntry } from '../../../api-facade/contracts'
import HistoryChainList from './HistoryChainList.vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiIcon from '../../../components/ui/UiIcon.vue'
import UiScrollArea from '../../../components/ui/UiScrollArea.vue'
import { interfacePages } from '../../../interface/application'
import { useJournalStore } from '../../../stores/journalStore'
import { useManualStore } from '../../../stores/manualStore'
import { useMembersStore } from '../../../stores/membersStore'
import { useToastStore } from '../../../stores/toastStore'
import { formatHistoryMoment } from '../../../utils/calendar'
import { historyDetails, historyEventTitle } from '../../../utils/historyEvent'

const { previewLabel, trigger } = useResourceCard()

const { entry } = defineProps<{ entry: JournalEntry & { comment?: string } }>()
const emit = defineEmits<{ close: []; select: [entry: JournalEntry] }>()
const location = interfacePages.history.children.chain
const journal = useJournalStore()
const manual = useManualStore()
const members = useMembersStore()
const toast = useToastStore()
const origin = ref(entry.id)
const { chain, pending, failed, retry } = useHistoryChain(() => origin.value)
const details = computed(() => historyDetails(entry, members.nameOf))
const parent = computed(() =>
	chain.value.find((e) => e.id === entry.parent?.eventId),
)
const linkLabel = computed(() =>
	entry.parent?.kind === 'correction' ? 'Исправляет' : 'Причина',
)
watch(
	() => entry.id,
	(id) => {
		if (!chain.value.some((e) => e.id === id)) origin.value = id
	},
)
let request = 0
watch(
	() => entry.id,
	() => {
		request++
	},
	{ flush: 'sync' },
)
onScopeDispose(() => {
	request++
})
const openParent = async () => {
	const id = entry.parent?.eventId
	if (id == null) return
	if (parent.value) {
		emit('select', parent.value)
		return
	}
	const own = ++request
	try {
		const target = await journal.get(id)
		if (own === request) emit('select', target)
	} catch (e) {
		if (own === request) toast.error(e)
	}
}
</script>
<template>
	<aside class="chain" @keydown.esc.stop="emit('close')">
		<UiScrollArea class="inside" role="region" :aria-label="location.label">
			<header class="chain__head">
				<h2>{{ location.label }}</h2>
				<button
					class="close"
					type="button"
					aria-label="Закрыть цепочку"
					@click="emit('close')"
				>
					<UiIcon name="x" :size="18" />
				</button>
			</header>
			<div v-if="pending" class="chain__status" role="status">
				Загрузка цепочки…
			</div>
			<div v-else-if="failed" class="chain__status" role="status">
				Не удалось загрузить цепочку
				<UiButton size="sm" variant="outline" @click="retry"
					>Повторить</UiButton
				>
			</div>
			<HistoryChainList
				v-else
				:events="chain"
				:selected="entry.id"
				@select="emit('select', $event)"
			/>
			<section class="details">
				<h3>{{ location.children.details.label }}</h3>
				<dl>
					<dt>Время</dt>
					<dd>
						<time :datetime="entry.createdDate">{{
							formatHistoryMoment(entry.createdDate)
						}}</time>
					</dd>
					<template v-for="fact in details" :key="fact.label"
						><dt>{{ fact.label }}</dt>
						<dd v-bind="trigger(fact.resource)">
							<UiChange
								v-if="fact.change && typeof fact.value === 'number'"
								:change="fact.value"
							/><template v-else>{{ fact.value }}</template>
						</dd></template
					>
					<dt>{{ linkLabel }}</dt>
					<dd v-if="!entry.parent">Нет</dd>
					<dd v-else-if="entry.parent.eventId == null">
						{{
							entry.parent.kind === 'correction' ? 'Событие скрыто' : 'Скрыта'
						}}
					</dd>
					<dd v-else>
						<UiButton
							full-width
							size="sm"
							variant="outline"
							type="button"
							@click="openParent"
							v-bind="previewLabel(parent && historyCard(parent))"
						>
							<span data-card-label>{{
								parent ? historyEventTitle(parent) : 'Открыть событие'
							}}</span>
						</UiButton>
					</dd>
				</dl>
				<div v-if="entry.comment" class="comment">
					Комментарий
					<p>{{ entry.comment }}</p>
				</div>
			</section>
		</UiScrollArea>
		<footer v-if="manual.canCorrect">
			<UiButton
				full-width
				variant="outline"
				icon="plus"
				@click="manual.startFix(entry)"
			>
				Добавить исправление
			</UiButton>
		</footer>
	</aside>
</template>
<style scoped>
.chain {
	container-type: inline-size;
	display: flex;
	flex-direction: column;
	overflow: hidden;
	background: var(--surface-card);
	border: 1px solid var(--border-subtle);
	border-radius: var(--radius-lg);
	min-width: 0;
}
.inside {
	flex: 1;
}
footer {
	padding: 8px 18px;
	border-top: 1px solid var(--border-subtle);
}
.chain__head {
	display: flex;
	align-items: center;
	justify-content: space-between;
	padding: 6px var(--space-5);
	border-bottom: 1px solid var(--border-subtle);
}
h2,
h3 {
	margin: 0;
	font: var(--type-h4);
	color: var(--text-strong);
}
.close {
	background: none;
	color: var(--text-muted);
	border: 0;
	cursor: pointer;
	padding: var(--space-2);
}
.close:hover {
	background: var(--surface-sunken);
}
.details,
.chain__status {
	display: grid;
	justify-items: start;
	gap: 6px;
	padding: 6px var(--space-5);
	font: var(--type-body-sm);
}
.details {
	grid-template-columns: minmax(0, 1fr);
	border-top: 1px solid var(--border-subtle);
}
dl {
	display: grid;
	grid-template-columns: auto minmax(0, 1fr);
	grid-auto-rows: minmax(28px, auto);
	column-gap: var(--space-3);
	align-items: center;
	width: 100%;
	margin: 0;
}
dt {
	color: var(--text-muted);
}
dd {
	margin: 0;
	text-align: right;
	overflow-wrap: anywhere;
}
.comment {
	width: 100%;
	padding-block: var(--space-2);
	border-top: 1px solid var(--border-subtle);
	color: var(--text-muted);
}
.comment p {
	margin: var(--space-1) 0 0;
	color: var(--text-body);
	white-space: pre-wrap;
	overflow-wrap: anywhere;
}
.details .ui-button {
	height: auto;
	min-height: 28px;
	padding-block: var(--space-1);
	white-space: normal;
	line-height: 1.25;
	overflow-wrap: anywhere;
}
@container (max-width:340px) {
	.details {
		padding: 6px 12px;
	}
	.chain__head {
		padding: 5px 12px;
	}
	footer {
		padding: 7px 12px;
	}
}
@container (max-width:285px) {
	dl dt:last-of-type,
	dl dd:last-of-type {
		grid-column: 1/-1;
	}
	dl dd:last-of-type {
		text-align: left;
	}
}
</style>
