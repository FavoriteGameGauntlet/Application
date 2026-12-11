import type { WheelGroup } from '../api-facade/contracts'
import { plural } from './plural'

export const wheelEntryNoun = (kind: WheelGroup['kind'], count: number) =>
	plural(
		count,
		kind === 'changes'
			? ['пункт', 'пункта', 'пунктов']
			: ['игра', 'игры', 'игр'],
	)
