import assert from 'node:assert/strict'
import { test } from 'node:test'
import { quantity, quantityUnit } from './quantity.ts'

test('Game counts agree across the panel and the completion condition', () => {
	for (const [count, standalone, after] of [
		[0, 'пройденных игр', 'пройденных игр'],
		[1, 'пройденная игра', 'пройденной игры'],
		[3, 'пройденные игры', 'пройденных игр'],
		[5, 'пройденных игр', 'пройденных игр'],
		[11, 'пройденных игр', 'пройденных игр'],
		[14, 'пройденных игр', 'пройденных игр'],
		[21, 'пройденная игра', 'пройденной игры'],
		[22, 'пройденные игры', 'пройденных игр'],
		[111, 'пройденных игр', 'пройденных игр'],
	] as const) {
		assert.equal(quantity(count, 'пройденная игра'), `${count} ${standalone}`)
		assert.equal(
			quantity(count, 'пройденная игра', 'genitive'),
			`${count} ${after}`,
		)
	}
})

test('Duration and event counts follow the preposition', () => {
	assert.equal(quantity(1, 'минута'), '1 минута')
	assert.equal(quantity(21, 'минута', 'accusative'), '21 минуту')
	assert.equal(quantity(2, 'минута', 'accusative'), '2 минуты')
	assert.equal(quantity(12, 'минута', 'accusative'), '12 минут')
	assert.equal(quantity(2, 'обмен', 'genitive'), '2 обменов')
	assert.equal(quantity(21, 'событие', 'genitive'), '21 события')
	assert.equal(quantity(3, 'завершение игры'), '3 завершения игры')
})

test('Wheel labels keep the game term for all count categories', () => {
	assert.equal(quantityUnit(1, 'прокрут'), 'прокрут')
	assert.equal(quantityUnit(2, 'прокрут'), 'прокрута')
	assert.equal(quantityUnit(5, 'прокрут'), 'прокрутов')
})

test('Completed effect counts agree in the notification', () => {
	assert.equal(quantity(1, 'завершённый эффект'), '1 завершённый эффект')
	assert.equal(quantity(3, 'завершённый эффект'), '3 завершённых эффекта')
	assert.equal(quantity(11, 'завершённый эффект'), '11 завершённых эффектов')
})
