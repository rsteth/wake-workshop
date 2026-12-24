// The guardrails: what a dropped file is checked against, in plain rules.
// Nothing here draws or touches the page, so the same checks can later run on
// a server or on a pull request exactly as they run in the browser.
//
// Units are metres, Y is up, as in glTF.

export const MB = 1024 * 1024

/** The six places on deck: the same ring the live rooms use. */
export const SEATS = 6
export const SEAT_RADIUS = 1.27
/** Every avatar is resized to this height in a room, so it is here too. */
export const AVATAR_HEIGHT = 1.7

/** No single file may be bigger than this, whatever it is. */
export const HARD_BYTES = 25 * MB

export const KINDS = {
  world: { label: 'World', one: 'the world', softBytes: 15 * MB, triangles: 300_000, texture: 4096, most: 1 },
  ship: { label: 'Ship', one: 'the ship', softBytes: 5 * MB, triangles: 80_000, texture: 2048, most: 1 },
  avatar: { label: 'Avatars', one: 'this avatar', softBytes: 2 * MB, triangles: 15_000, texture: 2048, most: SEATS },
  plant: { label: 'Plants', one: 'this plant', softBytes: 2 * MB, triangles: 20_000, texture: 2048, most: 12 },
  creature: { label: 'Floating creatures', one: 'this creature', softBytes: 2 * MB, triangles: 20_000, texture: 2048, most: 12 },
}

/** Compression this first preview cannot open. The live rooms can open the first two. */
const CANNOT_OPEN = {
  KHR_draco_mesh_compression: 'Draco compression',
  EXT_meshopt_compression: 'Meshopt compression',
  KHR_texture_basisu: 'KTX2 textures',
}

const round = (n) => (Math.abs(n) >= 100 ? Math.round(n).toLocaleString('en') : Math.abs(n) >= 10 ? n.toFixed(1) : n.toFixed(2))
export const metres = (n) => `${round(n)} m`
export const megabytes = (bytes) => (bytes < MB / 10 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / MB).toFixed(1)} MB`)
const times = (factor) => (factor < 1 ? `Make it ${Math.round(1 / factor).toLocaleString('en')} times smaller` : `Make it ${Math.round(factor).toLocaleString('en')} times bigger`)

/**
 * Looks at the first bytes of a file. A .glb starts with the letters "glTF", a
 * version number and then a block of text that lists what is inside.
 */
export function readGlb(buffer) {
  const view = new DataView(buffer)
  if (buffer.byteLength < 20 || view.getUint32(0, true) !== 0x46546c67) {
    return { ok: false, reason: 'This is not a .glb file. Export the model as glTF Binary (.glb), one file with everything inside.' }
  }
  if (view.getUint32(4, true) !== 2) return { ok: false, reason: 'This .glb is an old version 1 file. Export it again as glTF 2.0.' }
  const length = view.getUint32(12, true)
  if (view.getUint32(16, true) !== 0x4e4f534a || 20 + length > buffer.byteLength) {
    return { ok: false, reason: 'This .glb is cut short or damaged. Export it again.' }
  }
  let json
  try {
    json = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, length)))
  } catch {
    return { ok: false, reason: 'This .glb is damaged: its contents list cannot be read. Export it again.' }
  }
  const needs = (json.extensionsRequired ?? []).filter((name) => name in CANNOT_OPEN).map((name) => CANNOT_OPEN[name])
  if (needs.length) {
    return { ok: false, reason: `This file uses ${needs.join(' and ')}, which this first preview cannot open. Export it without compression to see it here.` }
  }
  return { ok: true, json }
}

/** The power of ten that brings `value` closest to `target`. 1 if it is already the closest. */
function powerOfTen(value, target) {
  return 10 ** Math.round(Math.log10(target / value))
}

/**
 * Checks one opened file.
 *
 * `facts` describes the model as it stands now, with any fix already applied:
 *   bytes, min, max (the corners of the box around it), triangles, texture (its
 *   largest picture's longest side), and for some kinds:
 *   ground  (world) height of the ground under the origin, or null if there is none
 *   deck    (ship)  height of the deck at the origin, or null if there is none
 *   seats   (ship)  how many of the six places have deck under them
 *
 * Each finding is { level, text, fix? }. Levels: 'stop' cannot be used,
 * 'look' works but should be looked at, 'fine' passed. A fix is something the
 * page can do in one tap: { label, kind, value }.
 */
export function check(kind, facts) {
  const rule = KINDS[kind]
  const found = []
  const add = (level, text, fix) => found.push(fix ? { level, text, fix } : { level, text })
  const size = [0, 1, 2].map((i) => facts.max[i] - facts.min[i])
  const centre = [0, 1, 2].map((i) => (facts.max[i] + facts.min[i]) / 2)
  const longest = Math.max(...size)

  // ---- weight ------------------------------------------------------------------
  if (facts.bytes > HARD_BYTES) add('stop', `At ${megabytes(facts.bytes)} this file is over the ${megabytes(HARD_BYTES)} limit for any one file. Smaller pictures or fewer triangles will bring it down.`)
  else if (facts.bytes > rule.softBytes) add('look', `${megabytes(facts.bytes)} is heavy for a phone. Under ${megabytes(rule.softBytes)} loads quickly.`)
  else add('fine', `${megabytes(facts.bytes)}: light enough for phones.`)

  if (facts.triangles === 0) add('stop', 'There is nothing to draw in this file: it has no surfaces.')
  else if (facts.triangles > rule.triangles) add('look', `${facts.triangles.toLocaleString('en')} triangles is a lot for a phone. Under ${rule.triangles.toLocaleString('en')} keeps it smooth.`)

  if (facts.texture > rule.texture) add('look', `Its largest picture is ${facts.texture} pixels across. ${rule.texture} is plenty and loads faster.`)

  if (!(longest > 0)) return found

  // ---- size and place, by kind -----------------------------------------------
  if (kind === 'avatar') {
    if (size[1] < Math.max(size[0], size[2]) * 0.8) {
      add('look', 'This figure is wider than it is tall. If it was made with Z pointing up, it is lying on its back.', { label: 'Stand it up', kind: 'upright' })
    }
    add('fine', `It is ${metres(size[1])} tall as made. In a room every figure is resized to ${metres(AVATAR_HEIGHT)} and stood on the deck, as it is here.`)
  }

  if (kind === 'ship') {
    if (longest < 4 || longest > 40) {
      const factor = powerOfTen(longest, 10)
      add(
        'look',
        `The ship is ${metres(longest)} long. Six people sit in a ring ${metres(SEAT_RADIUS * 2)} across, so a ship of 6 to 15 m works well.${factor !== 1 ? ' It may have been made in other units.' : ''}`,
        factor !== 1 ? { label: times(factor), kind: 'scale', value: factor } : undefined,
      )
    } else add('fine', `${metres(size[2])} long, ${metres(size[0])} wide, ${metres(size[1])} tall.`)

    const off = Math.hypot(centre[0], centre[2])
    if (off > Math.max(1, longest * 0.2)) {
      add('look', `The origin is ${metres(off)} from the middle of the ship. The origin should be the middle of the deck, where the ring of six gathers.`, { label: 'Centre it', kind: 'centre' })
    }
    if (facts.deck == null) add('look', 'There is no deck under the origin, so people would have nothing to stand on.')
    else if (Math.abs(facts.deck) > 0.15) {
      add('look', `The deck is ${metres(Math.abs(facts.deck))} ${facts.deck > 0 ? 'above' : 'below'} the origin, so people would ${facts.deck > 0 ? 'sink into it' : 'hang in the air'}.`, { label: 'Put the deck at the origin', kind: 'lift', value: -facts.deck })
    } else if (facts.seats < SEATS) add('look', `Only ${facts.seats} of the six places have deck under them. The ring is ${metres(SEAT_RADIUS * 2)} across, around the origin.`)
    else add('fine', 'All six places have deck under them.')
  }

  if (kind === 'world') {
    const across = Math.max(size[0], size[2])
    if (across < 30) {
      const factor = 10 ** Math.ceil(Math.log10(60 / across))
      add('look', `The world is only ${metres(across)} across, smaller than a place for a ship to sail. It may have been made in other units.`, { label: times(factor), kind: 'scale', value: factor })
    } else if (across > 20_000) {
      const factor = 10 ** -Math.ceil(Math.log10(across / 5_000))
      add('look', `The world is ${metres(across)} across, which is very large. It may have been made in centimetres or millimetres.`, { label: times(factor), kind: 'scale', value: factor })
    } else add('fine', `${metres(size[0])} by ${metres(size[2])}, ${metres(size[1])} high.`)

    const outside = facts.min[0] > 0 || facts.max[0] < 0 || facts.min[2] > 0 || facts.max[2] < 0
    if (outside) {
      add('look', 'The origin is outside the world. Everyone gathers at the origin, so it should be the spot you want people to arrive at.', { label: 'Centre it', kind: 'centre' })
    } else if (facts.ground == null) {
      add('fine', 'There is no ground under the origin. That is fine for a world of sky or floating things.')
    } else if (Math.abs(facts.ground) > 2) {
      add('look', `The ground at the origin is ${metres(Math.abs(facts.ground))} ${facts.ground > 0 ? 'above' : 'below'} it, so the ship would ${facts.ground > 0 ? 'start inside the ground' : 'start high in the air'}.`, { label: 'Put the ground at the origin', kind: 'lift', value: -facts.ground })
    } else add('fine', 'The origin sits on the ground, where everyone gathers.')
  }

  if (kind === 'plant' || kind === 'creature') {
    if (longest < 0.05 || longest > 40) {
      const factor = powerOfTen(longest, 1.5)
      add('look', `It is ${metres(longest)} across as made, which looks like other units.`, factor !== 1 ? { label: times(factor), kind: 'scale', value: factor } : undefined)
    } else add('fine', `${metres(longest)} across.`)
  }

  return found
}

/** The worst level among some findings: 'stop', 'look' or 'fine'. */
export function worst(findings) {
  return findings.some((f) => f.level === 'stop') ? 'stop' : findings.some((f) => f.level === 'look') ? 'look' : 'fine'
}

/** "World 3" -> "world-3": the short name used in a folder and a link. */
export function shortName(text) {
  return (
    text
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || ''
  )
}
