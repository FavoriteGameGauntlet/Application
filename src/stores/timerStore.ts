import { useParametersStore } from './parametersStore'
import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { api } from '../api-facade/api'
import type { Timer } from '../api-facade/contracts'
import { errorBody } from '../api-facade/errors'
import { StoreName } from '../enums/storeName'
import { formatClock } from '../utils/format'
import { useCurrentGameStore } from './currentGameStore'
import { useJournalStore } from './journalStore'
import { useMembersStore } from './membersStore'
import { useResourcesStore } from './resourcesStore'
import { useTimerSoundStore } from './timerSoundStore'
import { useSessionStore } from './sessionStore'
import { useToastStore } from './toastStore'

export const useTimerStore = defineStore(StoreName.Timer, () => {
	const timer = ref<Timer>()

	const session = useSessionStore()
	/** when the timer came from the server */
	const receivedAt = ref(session.gameTimeAt(Date.now()))

	const goal = computed(
		() =>
			timer.value?.duration ??
			useParametersStore().number('TimerDurationSeconds') ??
			0,
	)

	/** the server counts remainingTime up to the moment of the response, so the time is counted from it */
	const remaining = computed(() => {
		if (!timer.value) return goal.value
		if (timer.value.state !== 'running') return timer.value.remainingTime

		const passed = Math.max(
			0,
			Math.floor((session.gameTime - receivedAt.value) / 1000),
		)

		return Math.max(0, timer.value.remainingTime - passed)
	})

	/** a timer that has run out is over, even before the server tells so */
	const isRunning = computed(
		() =>
			!session.season?.access.paused &&
			timer.value?.state === 'running' &&
			remaining.value > 0,
	)

	const elapsed = computed(() => goal.value - remaining.value)

	/** the clock texts for the screens; none while there is no timer */
	const clock = computed(() =>
		timer.value
			? {
					remaining: formatClock(remaining.value),
					goal: formatClock(goal.value).slice(1),
				}
			: undefined,
	)

	const set = (value: Timer) => {
		timer.value = value
		session.tick()
		receivedAt.value = session.gameTime
	}

	/** the server deletes the timer with its game, so «no timer» is an answer, not a failure */
	let requestId = 0
	const load = async () => {
		const id = ++requestId
		try {
			const result = await api.timer.get()
			if (id === requestId) set(result)
		} catch (e) {
			if (id !== requestId) return
			if (errorBody(e)?.code !== 'CURRENT_TIMER_NOT_FOUND') throw e

			timer.value = undefined
		}
	}

	/** the server has a timer only for a current game, so without a game there is nothing to ask for */
	const clear = () => {
		requestId++
		timer.value = undefined
	}

	const toggleReason = computed(
		(): string | undefined =>
			session.readOnlyReason ??
			(!useCurrentGameStore().current?.game
				? 'Нет текущей игры'
				: isRunning.value && !useParametersStore().isOn('TimerPauseAllowed')
					? 'Пауза запрещена в этой партии'
					: undefined),
	)
	const toggle = async () => {
		if (toggleReason.value) return

		const toast = useToastStore()

		try {
			set(isRunning.value ? await api.timer.pause() : await api.timer.start())
			await useMembersStore().load()
		} catch (e) {
			toast.error(e)
		}
	}

	/** asks the server until it has finished the timer, then takes what the timer granted */
	let syncing = false

	const syncFinished = async () => {
		if (syncing || session.season?.access.paused) return
		syncing = true
		const finishedAt = timer.value?.lastActionDate

		for (
			let remainingAttempts = 10;
			remainingAttempts > 0;
			remainingAttempts--
		) {
			if (session.season?.access.paused) break
			try {
				await load()
			} catch (e) {
				// A temporary failure during timer replacement should surface only once.
				if (remainingAttempts === 1) useToastStore().error(e)
			}

			if (
				timer.value &&
				remaining.value > 0 &&
				(timer.value.state !== 'running' ||
					timer.value.lastActionDate !== finishedAt)
			) {
				await Promise.all([
					useCurrentGameStore().load(),
					useMembersStore().load(),
					useResourcesStore().loadMine(),
				]).catch((e) => useToastStore().error(e))
				useJournalStore().bump()
				break
			}

			await new Promise((resolve) => setTimeout(resolve, 500))
		}

		syncing = false
	}

	/** a hidden window may wake its interval once a minute, so the end gets a timeout of its own */
	let endTimeout: ReturnType<typeof setTimeout> | undefined

	const scheduleEnd = () => {
		clearTimeout(endTimeout)
		if (timer.value?.state !== 'running' || session.season?.access.paused)
			return

		const delay =
			receivedAt.value +
			timer.value.remainingTime * 1000 -
			session.gameTimeAt(Date.now())

		endTimeout = setTimeout(
			() => {
				session.tick()
			},
			Math.max(0, delay),
		)
	}

	const init = () => {
		setInterval(() => {
			session.tick()
		}, 1000)

		watch([timer, () => session.season?.access.paused], scheduleEnd)

		// the server finishes the timer within a second after the end and starts the next one
		watch(
			() =>
				!!session.season &&
				!session.waitingForEndCheck &&
				timer.value?.state === 'running' &&
				remaining.value === 0,
			(ended) => {
				if (!ended) return

				void useTimerSoundStore().play()
				void syncFinished()
			},
		)
	}

	return {
		timer,
		goal,
		isRunning,
		remaining,
		elapsed,
		clock,
		load,
		clear,
		toggleReason,
		toggle,
		init,
	}
})
