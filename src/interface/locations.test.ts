import assert from 'node:assert/strict'
import { test } from 'node:test'
import { interfacePages } from './application.ts'
import { locationOptions, locationTitle } from './locations.ts'

test('Home locations are available before any screen is mounted', () => {
	const labels = locationOptions(interfacePages.home).map(
		(option) => option.label,
	)
	for (const label of [
		'Текущая игра',
		'Таймер',
		'Очки',
		'Предметы',
		'Перки',
		'Эффекты',
		'Недавние события',
		'Награда за прохождение',
		'Награда за таймер',
		'Настройки пользователя',
		'Настройки таймера',
		'Настройки колеса',
		'Музыка прокрута',
		'Звук заряда',
		'Звук запуска',
		'Звук результата',
		'Звуки движения колеса',
	])
		assert.ok(labels.includes(label), label)
	assert.equal(labels.filter((label) => label === 'Таймер').length, 1)
	assert.ok(!labels.includes('Использование предмета'))
	assert.ok(!labels.includes('Завершение игры'))
})

test('Read-only pages do not inherit resource actions or the Home timer', () => {
	const resources = locationOptions(interfacePages.resources).map(
		(option) => option.label,
	)
	for (const label of [
		'Фильтры ресурсов',
		'Карточка ресурса',
		'Активные эффекты',
		'Ожидающие',
	])
		assert.equal(
			resources.filter((option) => option === label).length,
			1,
			label,
		)
	assert.ok(resources.includes('Использование предмета'))
	assert.ok(resources.includes('Применение перка'))
	assert.ok(resources.includes('Удаление предмета'))
	assert.ok(resources.includes('Завершение эффекта'))
	assert.ok(resources.includes('Изменения завершения эффекта'))
	for (const page of [interfacePages.catalog, interfacePages['user-detail']]) {
		const labels = locationOptions(page).map((option) => option.label)
		assert.ok(!labels.includes('Использование предмета'))
		assert.ok(!labels.includes('Удаление предмета'))
		assert.ok(!labels.includes('Таймер'))
	}
})

test('Every signed-in page exposes settings and notifications once', () => {
	for (const page of Object.values(interfacePages)) {
		const options = locationOptions(page)
		assert.equal(
			new Set(options.map((option) => option.value)).size,
			options.length,
		)
		assert.ok(options.every((option) => option.label.trim() && option.value))
		for (const label of ['Настройки пользователя', 'Уведомления'])
			assert.equal(
				options.filter((option) => option.label === label).length,
				page === interfacePages.login ? 0 : 1,
				page.label,
			)
	}
	assert.equal(locationTitle(interfacePages['admin-conditions']), 'Условия')
	assert.equal(locationTitle(interfacePages.home), 'Главная')
})

test('History owns the event feed, filters and chain details', () => {
	const labels = locationOptions(interfacePages.history).map(
		({ label }) => label,
	)
	for (const label of [
		'Фильтры истории',
		'Лента событий',
		'Цепочка событий',
		'Детали события',
	]) {
		assert.ok(labels.includes(label), label)
	}
	assert.ok(
		!locationOptions(interfacePages.resources).some(
			({ label }) => label === 'История',
		),
	)
})

test('Party parameters and membership actions have feedback locations', () => {
	const labels = locationOptions(interfacePages['admin-parameters']).map(
		({ label }) => label,
	)
	for (const label of [
		'Системный параметр',
		'Фильтры параметров',
		'Параметры партии',
	])
		assert.ok(labels.includes(label), label)
	const userLabels = locationOptions(interfacePages.users).map(
		({ label }) => label,
	)
	assert.ok(userLabels.includes('Фильтры участников'))
	assert.ok(userLabels.includes('Список участников'))
	assert.ok(!userLabels.includes('Выход из партии'))
	for (const page of [
		interfacePages.parties,
		interfacePages['admin-members'],
	]) {
		const actions = locationOptions(page).map(({ label }) => label)
		assert.ok(actions.includes('Выход из партии'))
		assert.ok(actions.includes('Передача роли создателя'))
	}
})

test('The points tabs own their filters and standings', () => {
	const labels = locationOptions(interfacePages.resources).map(
		({ label }) => label,
	)
	assert.ok(labels.includes('Фильтры личных очков'))
	assert.ok(labels.includes('Карточка личных очков'))
	assert.ok(labels.includes('Карточка общих очков'))
	assert.ok(labels.includes('Фильтры общих очков'))
	assert.ok(labels.includes('Рейтинг по очкам'))
	assert.ok(
		!locationOptions(interfacePages['user-detail']).some(
			({ label }) => label === 'Рейтинг по очкам',
		),
	)
})

test('Player exchanges expose the preview and payment', () => {
	const labels = locationOptions(interfacePages.exchanges).map(
		(option) => option.label,
	)
	for (const label of [
		'Фильтры обменов',
		'Список обменов',
		'Предпросмотр обмена',
		'Выбор ресурсов обмена',
		'Обмен',
		'Чем заплатить',
	])
		assert.ok(labels.includes(label), label)
})

test('Only party pages expose the shared player resources panel', () => {
	for (const [name, page] of Object.entries(interfacePages)) {
		const labels = locationOptions(page).map((option) => option.label)
		const outside = ['login', 'parties', 'feedback'].includes(name)
		assert.equal(
			labels.filter((label) => label === 'Ресурсы игрока').length,
			outside ? 0 : 1,
			name,
		)
		assert.ok(!labels.includes('Действия с ресурсами'), name)
	}
})

test('Wheel groups can be managed separately from entries', () => {
	const admin = locationOptions(interfacePages['admin-wheel']).map(
		({ label }) => label,
	)
	const catalog = locationOptions(interfacePages.catalog).map(
		({ label }) => label,
	)
	for (const label of ['Пункты', 'Игры', 'Карточка записи']) {
		assert.ok(admin.includes(label), label)
		assert.ok(catalog.includes(label), label)
	}
	for (const label of [
		'Группы пунктов',
		'Группы игр',
		'Добавление группы',
		'Настройки группы',
		'Удаление группы',
	]) {
		assert.equal(admin.filter((value) => value === label).length, 1, label)
		assert.ok(!catalog.includes(label), label)
	}
})

test('Event pages are shared and the details belong to the owning editor', () => {
	const labels = (page: Parameters<typeof locationOptions>[0]) =>
		locationOptions(page).map((o) => o.label)
	const effects = labels(interfacePages['admin-catalog-effects'])
	const perks = labels(interfacePages['admin-catalog-perks'])
	const rewards = labels(interfacePages['admin-rewards'])
	for (const page of [effects, perks, rewards])
		assert.equal(page.filter((l) => l === 'Событие').length, 1)
	for (const label of [
		'Условия завершения',
		'Группа условий',
		'Время действия',
		'Изменения при завершении',
	]) {
		assert.ok(effects.includes(label), label)
		assert.ok(!perks.includes(label) && !rewards.includes(label))
	}
	assert.ok(perks.includes('Применения и заряды'))
	assert.ok(rewards.includes('Состав награды'))
	assert.ok(rewards.includes('Изменение награды'))
})

test('Tab dialogs belong to admin sections and keep separate editor locations', () => {
	for (const [name, page] of Object.entries(interfacePages)) {
		const labels = locationOptions(page).map(({ label }) => label)
		assert.equal(
			labels.includes('Отмена изменений'),
			name.startsWith('admin-') && name !== 'admin-parameters',
			name,
		)
		for (const label of ['Открыть вкладку', 'Закрыть вкладку'])
			assert.equal(labels.includes(label), name.startsWith('admin-'), name)
	}
	const conditions = locationOptions(interfacePages['admin-conditions']).map(
		({ label }) => label,
	)
	const grants = locationOptions(
		interfacePages['admin-conditional-grants'],
	).map(({ label }) => label)
	assert.ok(conditions.includes('Условие') && !conditions.includes('Выдача'))
	assert.ok(grants.includes('Выдача') && !grants.includes('Условие'))
})
