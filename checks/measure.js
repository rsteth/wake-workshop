// Measuring a model: where its surfaces are, how big it is, and what a fix does to it. This is
// what the checks are run on, on the bench and wherever else a world is checked. It draws
// nothing and knows nothing about the page.
//
// Units are metres, Y is up, and the origin is where everyone gathers.
import * as THREE from 'three'
import { SEATS, SEAT_RADIUS } from './checks.js'

/** Where place `i` is on the deck and which way it faces: the same ring as a live room. */
export function seat(i) {
  const angle = (i / SEATS) * Math.PI * 2 + Math.PI / 6
  const x = Math.sin(angle) * SEAT_RADIUS
  const z = Math.cos(angle) * SEAT_RADIUS
  return { x, z, yaw: Math.atan2(-x, -z) }
}

const down = new THREE.Vector3(0, -1, 0)
const caster = new THREE.Raycaster()

/** Height of the first surface straight below a point, or null if there is none. */
function surfaceBelow(object, x, fromY, z) {
  caster.set(new THREE.Vector3(x, fromY, z), down)
  const hit = caster.intersectObject(object, true)[0]
  return hit ? hit.point.y : null
}

/**
 * Wraps a loaded model so that fixes can be applied to it without changing the
 * file: `fix` is { scale, upright, offset }. The wrapper is what gets measured.
 */
export function wrap(object) {
  const holder = new THREE.Group()
  holder.add(object)
  return holder
}

export const noFix = () => ({ scale: 1, upright: false, offset: [0, 0, 0] })

export function applyFix(holder, fix) {
  holder.scale.setScalar(fix.scale)
  holder.rotation.set(fix.upright ? -Math.PI / 2 : 0, 0, 0)
  holder.position.fromArray(fix.offset)
}

/** Measures a wrapped model as it stands, fix included. See checks.js for what the facts mean. */
export function measure(holder, kind, bytes) {
  const parent = holder.parent
  parent?.remove(holder)
  holder.updateMatrixWorld(true)

  const box = new THREE.Box3().setFromObject(holder)
  let triangles = 0
  let texture = 0
  holder.traverse((part) => {
    if (!part.isMesh) return
    const geometry = part.geometry
    triangles += Math.floor((geometry.index ? geometry.index.count : (geometry.attributes.position?.count ?? 0)) / 3)
    for (const material of [].concat(part.material ?? [])) {
      for (const value of Object.values(material)) {
        if (value?.isTexture && value.image) texture = Math.max(texture, value.image.width ?? 0, value.image.height ?? 0)
      }
    }
  })

  const empty = box.isEmpty()
  const facts = {
    bytes,
    min: empty ? [0, 0, 0] : box.min.toArray(),
    max: empty ? [0, 0, 0] : box.max.toArray(),
    triangles,
    texture,
  }
  if (!empty && kind === 'world') facts.ground = surfaceBelow(holder, 0, box.max.y + 1, 0)
  if (!empty && kind === 'ship') {
    // From head height, so a sail or a boom overhead is not mistaken for the deck.
    facts.deck = surfaceBelow(holder, 0, 2.5, 0)
    facts.seats = 0
    for (let i = 0; i < SEATS; i++) {
      const { x, z } = seat(i)
      const y = surfaceBelow(holder, x, 2.5, z)
      // A seat or a step up to 0.6 m still counts as deck.
      if (y !== null && facts.deck !== null && Math.abs(y - facts.deck) < 0.6) facts.seats++
    }
  }

  parent?.add(holder)
  return facts
}

/** Works out what one tap on a fix changes. Returns the new fix; the old one is left alone. */
export function nextFix(holder, fix, change) {
  const next = { scale: fix.scale, upright: fix.upright, offset: [...fix.offset] }
  if (change.kind === 'scale') {
    next.scale *= change.value
    next.offset = next.offset.map((v) => v * change.value)
  }
  if (change.kind === 'upright') next.upright = true
  if (change.kind === 'lift') next.offset[1] += change.value
  if (change.kind === 'centre') {
    const parent = holder.parent
    parent?.remove(holder)
    holder.updateMatrixWorld(true)
    const centre = new THREE.Box3().setFromObject(holder).getCenter(new THREE.Vector3())
    parent?.add(holder)
    next.offset[0] -= centre.x
    next.offset[2] -= centre.z
  }
  return next
}
