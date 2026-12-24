#!/usr/bin/env node
// Checks world folders the way the workshop bench checks dropped files, without a browser.
//
//   node check-world.mjs worlds/ada/harbour          one or more world folders
//   node check-world.mjs --all                       every world under worlds/
//   node check-world.mjs --changed origin/main       the worlds a branch changes, and that it
//                                                    changes nothing outside one artist's folder
//   --author <name>   with --changed: the GitHub username the change comes from. The folder
//                     must name that username in its artist.json, so that one account can
//                     change only its own worlds.
//   --root <folder>   where worlds/ is, if not the current folder
//
// Ends with exit code 1 if anything must be fixed. Notes alone do not fail it.
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { HARD_BYTES, MB, applyFix, check, measure, megabytes, nextFix, readGlb, wrap } from './lib.mjs'

/** The same names and limits the workshop's server holds a world to. */
const SHORT = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/
const MODEL = /^(?:world\.glb|ship\.glb|avatars\/[1-6]\.glb|extras\/(?:plants|creatures)\/(?:[1-9]|1[0-2])\.glb)$/
const WORLD_BYTES = 80 * MB
const SETTINGS_BYTES = 64 * 1024
const kindOf = (file) => (file === 'world.glb' ? 'world' : file === 'ship.glb' ? 'ship' : file.startsWith('avatars/') ? 'avatar' : file.startsWith('extras/plants/') ? 'plant' : 'creature')

// ---- opening a model without a browser --------------------------------------------------

/** The width and height written in the first bytes of a PNG, JPEG or WebP picture. */
export function pictureSize(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (bytes.length > 24 && view.getUint32(0) === 0x89504e47) return [view.getUint32(16), view.getUint32(20)]
  if (bytes.length > 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let at = 2
    while (at + 9 < bytes.length && bytes[at] === 0xff) {
      const marker = bytes[at + 1]
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) return [view.getUint16(at + 7), view.getUint16(at + 5)]
      at += 2 + view.getUint16(at + 2)
    }
  }
  if (bytes.length > 30 && view.getUint32(0) === 0x52494646 && view.getUint32(8) === 0x57454250 && view.getUint32(12) === 0x56503858) {
    return [1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16)), 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16))]
  }
  return [0, 0]
}

// The loader asks the browser to decode each picture. Here only its size is needed.
globalThis.self ??= globalThis
globalThis.createImageBitmap ??= async (blob) => {
  const [width, height] = pictureSize(new Uint8Array(await blob.arrayBuffer()))
  return { width, height, close() {} }
}

function open(buffer) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('it took too long to open')), 30000)
    new GLTFLoader().parse(
      buffer,
      '',
      (gltf) => (clearTimeout(timer), resolve(gltf.scene)),
      (error) => (clearTimeout(timer), reject(error)),
    )
  })
}

// ---- one world --------------------------------------------------------------------------

function filesUnder(dir, prefix = '') {
  const found = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const name = prefix + entry.name
    if (entry.isDirectory()) found.push(...filesUnder(path.join(dir, entry.name), `${name}/`))
    else found.push(name)
  }
  return found
}

const round = (n) => Math.round(n * 1000) / 1000
/** How a fix reads in world.json, for someone who cannot tap it. */
function written(file, fix) {
  const entry = { file }
  if (fix.scale !== 1) entry.scale = round(fix.scale)
  if (fix.upright) entry.upright = true
  if (fix.offset.some((v) => v !== 0)) entry.offset = fix.offset.map(round)
  return JSON.stringify(entry)
}

/**
 * Checks one world folder. Returns its findings: [{ file, level, text }], where level is
 * 'stop' (must be fixed), 'look' (a note) or 'fine'.
 */
export async function checkWorld(dir, { artist, world }) {
  const found = []
  const say = (file, level, text) => found.push({ file, level, text })
  if (!SHORT.test(artist)) say('', 'stop', `The artist folder "${artist}" is not a short name. Use lowercase letters, digits and hyphens.`)
  if (!SHORT.test(world) || world === 'avatars') say('', 'stop', `The world folder "${world}" is not a short name. Use lowercase letters, digits and hyphens, and not "avatars".`)

  const files = filesUnder(dir)
  const models = files.filter((file) => MODEL.test(file))
  for (const file of files) {
    if (file === 'world.json' || MODEL.test(file) || /(^|\/)readme\.md$/i.test(file)) continue
    say(file, 'stop', 'This file is not part of a world. A world holds world.json, world.glb, ship.glb, avatars/1.glb to 6.glb, extras/plants/1.glb to 12.glb and extras/creatures/1.glb to 12.glb.')
  }

  // The settings file: required as soon as there is a model beside it.
  let settings = {}
  if (!files.includes('world.json')) {
    if (models.length) say('world.json', 'stop', 'There is no world.json. Copy it from the example world and give the world its name.')
  } else {
    const text = fs.readFileSync(path.join(dir, 'world.json'))
    try {
      if (text.byteLength > SETTINGS_BYTES) throw new Error('too big')
      settings = JSON.parse(text.toString('utf8'))
      if (typeof settings !== 'object' || settings === null || Array.isArray(settings)) throw new Error('not an object')
    } catch {
      settings = {}
      say('world.json', 'stop', 'world.json cannot be read. It must be one JSON object, under 64 KB.')
    }
    if (typeof settings.name !== 'string' || !settings.name.trim()) say('world.json', 'stop', 'world.json needs a "name": the name people see for this world.')
    if (settings.artist !== undefined && settings.artist !== artist) say('world.json', 'stop', `"artist" in world.json is "${settings.artist}", but the folder is "${artist}". They must be the same.`)
  }
  const listed = [settings.world, settings.ship, ...[].concat(settings.avatars ?? []), ...[].concat(settings.extras?.plants ?? []), ...[].concat(settings.extras?.creatures ?? [])].filter((entry) => entry && typeof entry === 'object')
  for (const entry of listed) {
    if (typeof entry.file !== 'string' || !MODEL.test(entry.file)) say('world.json', 'stop', `world.json names "${entry.file}", which is not a file a world can hold.`)
    else if (!models.includes(entry.file)) say('world.json', 'stop', `world.json names ${entry.file}, but that file is not in the folder.`)
  }

  let total = 0
  for (const file of models) {
    const bytes = fs.readFileSync(path.join(dir, file))
    total += bytes.byteLength
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
    if (bytes.subarray(0, 40).toString('latin1').startsWith('version https://git-lfs')) {
      say(file, 'stop', 'This is a Git LFS pointer, not the model itself. Add the .glb file to the repository directly.')
      continue
    }
    if (bytes.byteLength > HARD_BYTES) {
      say(file, 'stop', `At ${megabytes(bytes.byteLength)} this file is over the ${megabytes(HARD_BYTES)} limit for any one file. Smaller pictures or fewer triangles will bring it down.`)
      continue
    }
    const header = readGlb(buffer)
    if (!header.ok) {
      say(file, 'stop', header.reason)
      continue
    }
    const entry = listed.find((e) => e.file === file) ?? {}
    const fix = { scale: typeof entry.scale === 'number' && entry.scale > 0 ? entry.scale : 1, upright: entry.upright === true, offset: Array.isArray(entry.offset) && entry.offset.length === 3 ? entry.offset.map(Number) : [0, 0, 0] }
    try {
      const holder = wrap(await open(buffer))
      applyFix(holder, fix)
      const kind = kindOf(file)
      for (const finding of check(kind, measure(holder, kind, bytes.byteLength))) {
        if (finding.level === 'fine') continue
        const how = finding.fix ? ` To fix it, give this file's entry in world.json as ${written(file, nextFix(holder, fix, finding.fix))}.` : ''
        say(file, finding.level, finding.text + how)
      }
    } catch (error) {
      say(file, 'stop', `This file would not open (${error?.message ?? 'no reason given'}). Export it again as a .glb.`)
    }
    if (!found.some((f) => f.file === file)) say(file, 'fine', `${megabytes(bytes.byteLength)}, passes.`)
  }
  if (total > WORLD_BYTES) say('', 'stop', `The world's files come to ${megabytes(total)}. A world can hold ${WORLD_BYTES / MB} MB in all.`)
  if (!models.length && !found.length) say('', 'fine', 'An empty world: nothing to check. It shows the grey stand-ins.')
  return found
}

// ---- whose folder -----------------------------------------------------------------------

const USERNAME = /^[A-Za-z0-9-]{1,39}$/

/** The GitHub username an artist.json names, or null if it names none. `text` is the file's contents, or null if there is no file. */
export function namedIn(text) {
  if (text === null) return null
  try {
    const parsed = JSON.parse(text)
    return typeof parsed?.github === 'string' && USERNAME.test(parsed.github) ? parsed.github : null
  } catch {
    return null
  }
}

/**
 * What is wrong with an artist folder's artist.json, as a list of lines. `now` is the file
 * as the change leaves it, `before` as it was on the branch being merged into (null: not
 * there), and `author` the GitHub username the change comes from, when that is known.
 */
export function checkArtist(artist, { now, before = null, author = null }) {
  const problems = []
  const named = namedIn(now)
  if (now === null) problems.push(`worlds/${artist}/artist.json is missing. It names the GitHub account this folder belongs to: {"github": "your-username"}.`)
  else if (!named) problems.push(`worlds/${artist}/artist.json has to name a GitHub username: {"github": "your-username"}.`)
  if (!author) return problems
  const same = (a, b) => a.toLowerCase() === b.toLowerCase()
  const owner = namedIn(before)
  if (owner && !same(owner, author)) problems.push(`The folder worlds/${artist} belongs to the GitHub account ${owner}, and this change comes from ${author}. An artist's folder is changed only from its own account.`)
  else if (!owner && named && !same(named, author)) problems.push(`worlds/${artist}/artist.json names ${named}, but this change comes from ${author}. A new folder names the account that adds it.`)
  return problems
}

// ---- which worlds -----------------------------------------------------------------------

/** Every world folder under root/worlds, examples (names starting with an underscore) left out. */
export function allWorlds(root) {
  const base = path.join(root, 'worlds')
  const dirs = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory() && !e.name.startsWith('_') && !e.name.startsWith('.')).map((e) => e.name) : [])
  return dirs(base).flatMap((artist) => dirs(path.join(base, artist)).map((world) => ({ artist, world })))
}

/**
 * What a list of changed paths touches: the worlds to check, and what is wrong with the
 * change itself. A change may touch one artist's folder and nothing else.
 */
export function changedWorlds(paths) {
  const problems = []
  const worlds = new Map()
  const artists = new Set()
  for (const file of paths) {
    // Beside its world folders, an artist's folder holds its artist.json and may hold a note.
    if (/^worlds\/[^/_][^/]*\/(?:artist\.json|readme\.md)$/i.test(file)) {
      artists.add(file.split('/')[1])
      continue
    }
    const parts = file.split('/')
    if (parts[0] !== 'worlds' || parts.length < 3) {
      problems.push(`${file} is outside worlds/. A world's pull request changes only its artist's own folder.`)
      continue
    }
    if (parts[1].startsWith('_')) {
      problems.push(`${file} is in an example folder. Copy the example under your own name and leave it as it is.`)
      continue
    }
    artists.add(parts[1])
    if (parts.length >= 4) worlds.set(`${parts[1]}/${parts[2]}`, { artist: parts[1], world: parts[2] })
    else problems.push(`${file} sits beside the world folders. Files belong inside a world's own folder.`)
  }
  if (artists.size > 1) problems.push(`This changes the folders of ${artists.size} artists (${[...artists].join(', ')}). One pull request changes one artist's folder.`)
  return { worlds: [...worlds.values()], artists: [...artists], problems }
}

// ---- running it -------------------------------------------------------------------------

const MARK = { stop: 'FIX ', look: 'note', fine: 'ok  ' }

export async function run(args, print = console.log) {
  let root = '.'
  let mode = 'folders'
  let base = ''
  let author = null
  const folders = []
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--root') root = args[++i]
    else if (args[i] === '--all') mode = 'all'
    else if (args[i] === '--changed') (mode = 'changed'), (base = args[++i])
    else if (args[i] === '--author') author = args[++i] || null
    else folders.push(args[i])
  }
  let worlds = []
  const problems = []
  const artistFile = (artist) => {
    const file = path.join(root, 'worlds', artist, 'artist.json')
    return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null
  }
  if (mode === 'all') {
    worlds = allWorlds(root)
    for (const artist of new Set(worlds.map((w) => w.artist))) problems.push(...checkArtist(artist, { now: artistFile(artist) }))
  } else if (mode === 'changed') {
    const git = (...command) => execFileSync('git', ['-C', root, ...command], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
    const change = changedWorlds(git('diff', '--name-only', '--no-renames', `${base}...HEAD`).split('\n').filter(Boolean))
    worlds = change.worlds
    problems.push(...change.problems)
    // The folder as it was where this change started, to see whose it already is.
    const start = git('merge-base', base, 'HEAD').trim()
    for (const artist of change.artists) {
      if (!fs.existsSync(path.join(root, 'worlds', artist))) continue // the whole folder is removed
      let before = null
      try {
        before = git('show', `${start}:worlds/${artist}/artist.json`)
      } catch {}
      problems.push(...checkArtist(artist, { now: artistFile(artist), before, author }))
    }
  } else {
    for (const folder of folders) {
      const parts = path.resolve(root, folder).split(path.sep)
      worlds.push({ artist: parts.at(-2), world: parts.at(-1), dir: path.resolve(root, folder) })
    }
  }

  const lines = []
  let stops = problems.length
  for (const problem of problems) lines.push(`${MARK.stop} ${problem}`)
  for (const { artist, world, dir = path.join(root, 'worlds', artist, world) } of worlds) {
    lines.push('', `worlds/${artist}/${world}`)
    if (!fs.existsSync(dir)) {
      lines.push(`  ${MARK.fine} This world is removed.`)
      continue
    }
    for (const finding of await checkWorld(dir, { artist, world })) {
      if (finding.level === 'stop') stops++
      lines.push(`  ${MARK[finding.level]} ${finding.file ? `${finding.file}: ` : ''}${finding.text}`)
    }
  }
  if (!worlds.length && !problems.length) lines.push('No world to check.')
  lines.push('', stops ? `${stops} ${stops === 1 ? 'thing needs' : 'things need'} fixing before this can go to the workshop.` : 'Everything passes. Notes, if any, are for you to weigh.')
  for (const line of lines) print(line)
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### World checks\n\n\`\`\`\n${lines.join('\n').trim()}\n\`\`\`\n`)
  return stops ? 1 : 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  process.exit(await run(process.argv.slice(2)))
}
