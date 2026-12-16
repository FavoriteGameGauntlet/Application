import type { WheelGroup } from '../api-facade/contracts'
import { quantityUnit } from './quantity'

export const wheelEntryNoun = (kind: WheelGroup['kind'], count: number) =>
	quantityUnit(count, kind === 'changes' ? 'пункт' : 'игра')
