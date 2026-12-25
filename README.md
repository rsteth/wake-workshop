# Wake workshop

[Wake](https://wake.fm) is a small place to meet. Up to six people share a room aboard a
ship, and the ship travels through a world.

The workshop is where an artist makes a world for Wake. There are two ways to do it, and
you can use either:

- **On the bench**, a page at [wake.fm/workshop](https://wake.fm/workshop). You drop in
  your models, see them in place, fix what the bench points out, save, and publish.
- **Through GitHub**, in this repository. You keep your world in a folder here and change
  it with pull requests. The same checks the bench runs are run on every push, and the
  bench is where you decide when a version goes live.

This page describes what a world is made of, and then each way.

## Where things stand

As of 25 December 2026:

- The bench works: dropping files in, the checks, saving and publishing.
- A world is public only after it has been let live, as set out under Publishing.
- Through GitHub, the checks run on every push and pull request, and the bench can look at
  a world here and show its preflight. Putting a GitHub world live needs your GitHub
  account connected on the bench: press **Connect GitHub** there, once. It asks GitHub
  only who you are.
- A live world's address shows the world itself, to look around in, with a button, Meet
  here with friends, that opens a room in that world. Plants and floating creatures are not
  drawn in a room yet. A preflight address has no room.

## Getting in

The workshop opens by invitation. If you have been invited, go to
[wake.fm/workshop](https://wake.fm/workshop) and type the email address the invitation went
to. A one-time code is sent there, and typing it in opens the bench.

## What a world is made of

A world is a handful of `.glb` models and one settings file. Every part is optional: where
you leave one out, a plain grey stand-in shows in its place.

| Part | How many | Where it goes |
| --- | --- | --- |
| World | one | The place itself. Its origin is where everyone gathers. |
| Ship | one | Floats 10 m above the gathering point. Six people stand on its deck. |
| Avatars | up to six | Each is shown 1.7 m tall at a place on deck. With fewer than six, they take turns round the ring. |
| Plants | up to twelve | Stand on the ground in a ring round the ship. |
| Floating creatures | up to twelve | Hang in the air round the ship. |

On the bench you don't build a folder by hand: the bench names the files when it saves.
Through GitHub you make the same folder yourself. Either way it looks like this:

```
your-world/
  world.json                  the settings file
  world.glb                   the world
  ship.glb                    the ship
  avatars/1.glb ... 6.glb     the figures
  extras/plants/1.glb ... 12.glb
  extras/creatures/1.glb ... 12.glb
```

The folder [`worlds/_example-artist/example-world`](worlds/_example-artist/example-world)
in this repository is that shape with nothing in it yet, and a note in each slot.

## Rules for every model

- One `.glb` file (glTF 2.0, binary).
- Y is up.
- One unit is one metre.
- No Draco or Meshopt compression and no KTX2 textures. The bench cannot open those yet.

Where things sit:

- **World:** its origin is the spot people arrive at, so put it inside the world, with the
  ground within 2 m of it. A world with no ground under the origin is fine too, for a place
  of sky or floating things.
- **Ship:** its origin is the middle of the deck, bow towards +Z. Six people gather in a
  ring about 2.5 m across, so leave that much deck clear, level with the origin.
- **Avatar:** standing up. Any size is accepted, since each is resized to 1.7 m.

## Sizes

A file over 25 MB is turned away, whatever it is. Below that, the bench adds a note when a
file is heavy for a phone:

| | Heavy for a phone above |
| --- | --- |
| World | 15 MB, 300,000 triangles, pictures 4096 px across |
| Ship | 5 MB, 80,000 triangles, pictures 2048 px across |
| Avatar | 2 MB, 15,000 triangles, pictures 2048 px across |
| Plant or creature | 2 MB, 20,000 triangles, pictures 2048 px across |

A ship of 6 to 15 m long works well, and the bench says so if yours is under 4 m or over
40 m. A world should be at least 30 m across.

These are first figures and may change as real worlds come in.

## What the bench does with a file

Each file you drop is opened in your browser, drawn in place, and checked. Nothing leaves
your device until you press Save.

Most findings are notes, not refusals, and many come with a fix you can tap:

- **Make it 100 times smaller** (or bigger), for a model made in other units.
- **Centre it**, when the origin is off to one side.
- **Put the deck at the origin** or **Put the ground at the origin**.
- **Stand it up**, for a figure made with Z pointing up.

A fix never changes your model. It is written into the settings file, `world.json`:

```json
{
  "name": "Harbour",
  "artist": "your-name",
  "world": { "file": "world.glb", "from": "harbour-final.glb", "scale": 0.01 },
  "ship": { "file": "ship.glb", "from": "boat.glb", "offset": [0, -0.4, 0] },
  "avatars": [{ "file": "avatars/1.glb", "from": "me.glb", "upright": true }],
  "extras": { "plants": [], "creatures": [] }
}
```

`from` is the name the file had when you dropped it. `scale`, `upright` and `offset` appear
only where you tapped a fix.

## Saving

Type a name for the world and your artist name, then press **Save this world**.

- A saved world is a draft that only you can open.
- You can keep ten saved worlds, each up to 80 MB in all.
- Opening a saved world puts it back on the bench. Saving under the same name replaces it,
  and a new name makes a copy.
- Delete removes every file in it, after asking once.
- Your email address is not stored with your files.

## Publishing

Each saved world has a **Publish** button.

- Publishing sets a copy of the saved world aside under its own address,
  `wake.fm/c/your-name/your-world`.
- The first part of that address is the artist name you typed. A name belongs to whoever
  publishes under it first.
- Publishing again replaces the copy. Until you do, changes to the saved world change
  nothing that is published.
- You can have ten published worlds. They are listed on the bench, under your saved ones.
- **Unpublish** takes a world down. The saved world stays as it is.

A published world is not public straight away. Your first world waits for a first look from
Wake. Once it has been let live, anyone who has its address can look around it and meet
in it, and worlds you publish afterwards go live at once.

## Through GitHub

Your worlds live in a folder of your own, `worlds/your-name/`, with one folder inside it
for each world. `your-name` is the first part of your worlds' addresses on Wake.

### Add a world

1. Fork this repository.
2. Copy the folder `worlds/_example-artist` and give the copy your own short name, for
   example `worlds/your-name`. A short name is lowercase letters, digits and hyphens.
3. In your copy, write your GitHub username in `artist.json`. It says whose folder this
   is, and from then on only that account can change it.
4. Rename `example-world` to your world's short name, put your `.glb` files in it under
   the names shown above, and give the world its name in `world.json`.
5. Open a pull request. It may change your own folder and nothing else.

### The checks

Every push and every pull request is checked, by the same checks the bench runs. Open the
check named "Check worlds" on your pull request to read what it found:

- `FIX` marks something that must be fixed before the world can go to the workshop.
- `note` marks something to weigh, such as a file that is heavy for a phone. Where the
  bench would offer a fix to tap, the note gives the line to write in `world.json`.

You can run the same checks on your own computer. See [`checks`](checks).

### Looking at it, and going live

A world here is changed here, never on the bench. The bench is where you look at it and
decide what is live:

- Under **From GitHub** on the bench, type the name of your world's folder and press
  **Look on GitHub**. With a pull request's number, it shows that pull request's newest
  push.
- **Preflight** shows that version to you. Its address stays the same for a world,
  `wake.fm/workshop/preview/your-name/your-world`, and always shows the newest version on
  the main branch. Add `?pr=12` for pull request 12. Only people signed in to the workshop
  can open it.
- Once your pull request is merged into the main branch, **Put this version live** makes
  it the version at your world's address. Nothing here changes what is live by itself: a
  merge waits until you press that button.
- The five versions that most recently went live are kept, and **Go back** puts an earlier
  one live again.
- A first world waits for a first look from Wake, the same as a world from the bench.

