/**
 * Chinese or Japanese, told by characters only one of them writes. The national
 * character sets already list them: 绝 and 這 are in the Chinese ones only, 駅 and 気
 * in the Japanese one only. Characters both use (大丈夫) prove nothing.
 */
export type HanOrigin = 'Chinese' | 'Japanese'

/** The Chinese characters of a two-byte encoding, read from the decoder every platform has. */
function characters(encoding: string, lead: [number, number], trail: [number, number]): Set<string> {
  const decoder = new TextDecoder(encoding)
  const found = new Set<string>()
  for (let a = lead[0]; a <= lead[1]; a += 1) {
    for (let b = trail[0]; b <= trail[1]; b += 1) {
      const decoded = decoder.decode(new Uint8Array([a, b]))
      if (/^\p{Script=Han}$/u.test(decoded)) found.add(decoded)
    }
  }
  return found
}

interface CharacterSets { chinese: ReadonlyArray<Set<string>>; japanese: Set<string> }
let sets: CharacterSets | null = null

function characterSets(): CharacterSets {
  if (sets) return sets
  try {
    sets = {
      chinese: [characters('gb2312', [0xb0, 0xf7], [0xa1, 0xfe]), characters('big5', [0xa4, 0xf9], [0x40, 0xfe])],
      japanese: characters('shift_jis', [0x88, 0xea], [0x40, 0xfc]),
    }
  } catch {
    // A platform without these decoders knows nothing, so every text stays undecided.
    sets = { chinese: [], japanese: new Set() }
  }
  return sets
}

/** Null when nothing, or both, is proven. */
export function hanOrigin(text: string): HanOrigin | null {
  const { chinese, japanese } = characterSets()
  let isChinese = false
  let isJapanese = false
  for (const ch of text.match(/\p{Script=Han}/gu) ?? []) {
    const inChinese = chinese.some((set) => set.has(ch))
    if (ch === '々' || ch === '〆' || (japanese.has(ch) && !inChinese)) isJapanese = true
    else if (inChinese && !japanese.has(ch)) isChinese = true
  }
  if (isChinese === isJapanese) return null
  return isChinese ? 'Chinese' : 'Japanese'
}
