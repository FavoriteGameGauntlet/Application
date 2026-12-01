<script setup lang="ts">
import { Temporal } from '@js-temporal/polyfill'
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppLogo from '../../components/AppLogo.vue'
import TopbarControls from '../../components/TopbarControls.vue'
import UiBadge from '../../components/ui/UiBadge.vue'
import UiButton from '../../components/ui/UiButton.vue'
import UiCountBadge from '../../components/ui/UiCountBadge.vue'
import UiPageTitle from '../../components/ui/UiPageTitle.vue'
import { useFeedbackStore } from '../../stores/feedbackStore'
import { useToastStore } from '../../stores/toastStore'
import FeedbackDialog from './components/FeedbackDialog.vue'
import { interfacePages as pages } from '../../interface/application'

const router = useRouter()
const store = useFeedbackStore()
const loading = ref(true)
const failed = ref(false)
const writing = ref(false)

const load = async () => {
	loading.value = true
	failed.value = false
	try {
		await store.load()
	} catch (e) {
		failed.value = true
		useToastStore().error(e)
	} finally {
		loading.value = false
	}
}

const dateOf = (iso: string) =>
	Temporal.Instant.from(iso)
		.toZonedDateTimeISO(Temporal.Now.timeZoneId())
		.toLocaleString('ru-RU', { dateStyle: 'long', timeStyle: 'short' })

onMounted(load)
</script>

<template>
	<div class="feedback">
		<header class="topbar">
			<AppLogo :height="32" />
			<div class="topbar__spacer"></div>
			<TopbarControls />
		</header>
		<div class="scroll">
			<div class="content">
				<div>
					<UiButton variant="ghost" icon="arrow-left" @click="router.back()"
						>Назад</UiButton
					>
				</div>
				<div class="head">
					<UiPageTitle :location="pages.feedback" />
					<UiCountBadge v-if="!loading && !failed" :value="store.list.length" />
					<div class="head__spacer"></div>
					<UiButton
						icon="plus"
						:disabled="loading || failed"
						@click="writing = true"
						>Написать</UiButton
					>
				</div>
				<div v-if="loading" class="empty" role="status">
					Загрузка обращений…
				</div>
				<div v-else-if="failed" class="empty" role="status">
					<span>Не удалось загрузить обращения</span>
					<UiButton variant="outline" @click="load"
						>Повторить загрузку</UiButton
					>
				</div>
				<template v-else>
					<div v-if="!store.list.length" class="empty">
						<span>Пока нет обращений</span>
					</div>
					<article v-for="entry in store.list" :key="entry.id" class="entry">
						<div class="entry__head">
							<div class="entry__badges">
								<UiBadge>{{
									entry.type === 'bug' ? 'Ошибка' : 'Пожелание'
								}}</UiBadge>
								<UiBadge v-if="entry.context.version"
									>Версия приложения: {{ entry.context.version }}</UiBadge
								>
								<UiBadge v-if="entry.context.platform"
									>Операционная система: {{ entry.context.platform }}</UiBadge
								>
							</div>
							<time :datetime="entry.createdDate">{{
								dateOf(entry.createdDate)
							}}</time>
						</div>
						<dl v-if="entry.page || entry.form" class="entry__facts">
							<div v-if="entry.page" class="entry__fact">
								<dt>Страница</dt>
								<dd>{{ entry.page }}</dd>
							</div>
							<div v-if="entry.form" class="entry__fact">
								<dt>Форма или блок</dt>
								<dd>{{ entry.form }}</dd>
							</div>
						</dl>
						<p class="entry__text">{{ entry.text }}</p>
					</article>
				</template>
			</div>
		</div>
		<FeedbackDialog v-if="writing" @close="writing = false" />
	</div>
</template>

<style scoped>
.feedback {
	display: flex;
	flex-direction: column;
	height: 100%;
	min-width: 1100px;
	background: var(--surface-page);
}

.topbar {
	position: relative;
	z-index: 10;
	display: flex;
	flex: none;
	align-items: center;
	gap: 12px;
	height: var(--topbar-h);
	padding: 0 24px;
	background: var(--surface-card);
	border-bottom: 1px solid var(--border-subtle);
}

.topbar__spacer,
.head__spacer {
	flex: 1;
}

.scroll {
	flex: 1;
	min-height: 0;
	overflow: auto;
}

.content {
	display: flex;
	flex-direction: column;
	gap: var(--space-4);
	width: 100%;
	max-width: var(--container-max);
	padding: var(--space-8);
	margin: 0 auto;
}

.head {
	display: flex;
	align-items: center;
	gap: 12px;
	margin-bottom: var(--space-3);
}

.empty {
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: var(--space-5);
	padding: var(--space-16);
	color: var(--text-muted);
}

.entry {
	display: flex;
	flex-direction: column;
	gap: var(--space-4);
	padding: var(--space-6) var(--space-8);
	background: var(--surface-card);
	border: 1px solid var(--border-subtle);
	border-radius: var(--radius-lg);
}

.entry__head {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	justify-content: space-between;
	gap: var(--space-3) var(--space-6);
}

.entry__head time {
	margin-left: auto;
	white-space: nowrap;
	font: var(--type-body-sm);
	color: var(--text-muted);
}

.entry__text {
	margin: 0;
	white-space: pre-wrap;
	overflow-wrap: anywhere;
	font: var(--type-body);
	color: var(--text-body);
}

.entry__badges {
	display: flex;
	flex-wrap: wrap;
	gap: var(--space-2);
	min-width: 0;
}

.entry__facts {
	display: flex;
	flex-wrap: wrap;
	gap: var(--space-2) var(--space-8);
	margin: 0;
}

.entry__fact {
	display: flex;
	align-items: baseline;
	gap: var(--space-2);
	min-width: 0;
	max-width: 100%;
	font: var(--type-body-sm);
}

.entry__fact dt {
	flex: none;
	color: var(--text-muted);
}

.entry__fact dd {
	min-width: 0;
	margin: 0;
	overflow-wrap: anywhere;
	font-weight: var(--fw-medium);
	color: var(--text-strong);
}
</style>
