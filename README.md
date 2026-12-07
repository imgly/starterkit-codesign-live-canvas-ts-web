# Live canvas: a design agent in CE.SDK's editor

Live canvas is CE.SDK's design editor with a chat beside it: a person describes a design, and a CoDesign design agent
builds it on the canvas they are looking at. Every change the agent makes appears as it makes it, and every change the
person makes by hand is what the agent sees next.

Use it as a starting point: copy the repo, keep what fits your product, replace the rest.

Terms used below: **CE.SDK** is IMG.LY's design engine and editor. A **design** is a CE.SDK scene. The **CoDesign
SDK** (`@imgly/codesign-sdk`) gives an AI model the tools to read, change, preview and export designs. The
**executor** is where those tools run a CE.SDK engine: in this kit, the editor's own engine, in the page. The
**backend** is your server: it holds the CoDesign license key and adds it to what the page sends to IMG.LY.

## What you need

- Node.js 22.9 or newer, and a desktop browser (the page is tested in desktop Chrome).
- A **CE.SDK license key** for the editor while you develop on your machine, the kind a CE.SDK web editor uses. A
  30-day trial key works: sign up in the [IMG.LY dashboard](https://img.ly/dashboard), which shows it. It goes in
  `VITE_CESDK_LICENSE`.
- A **CoDesign license key**, which pays for model calls, generated images and exports.
  [Contact sales](https://img.ly/forms/contact-sales/) to get a CoDesign license key. It goes in
  `IMGLY_GATEWAY_API_KEY`, which only the backend reads. It is not the CE.SDK key.

## Run it

```sh
npm install
cp .env.template .env      # then fill in the two keys
npm run dev                # http://localhost:5199
```

With pnpm: `pnpm install` and `pnpm dev`.

`npm run dev` starts the page and the backend on one origin, and signs every request in as one local person (`dev`,
or `DEV_USER`). Ask for a design in the chat, then export it from the File menu: the model calls and the export are
charged to your CoDesign license key.

Other scripts: `npm run check` (type-check), `npm run build` and `npm run build:server` (see **Deploy it**),
`npm run preview` (the built page with the backend, on your machine).

## Read `src/session.ts` first

The agent's tools come from one call. The executor is the editor's own engine, so what the agent changes is what the
person sees:

```ts
import { prepareCoDesign } from '@imgly/codesign-sdk';
import { browserExecutor } from '@imgly/codesign-sdk/browser';

const codesign = prepareCoDesign({
  conversation: 'live-canvas',
  executors: browserExecutor({
    engine: cesdk.engine, // the editor's engine: the agent edits the canvas
    metering: { baseURL: `${location.origin}/metering`, bearer }, // every export is charged through your backend
    isolation: 'standard' // a sandboxed frame; the kit starts with 'none' (see Isolation below)
  }),
  plugins: [],
  gateway: { baseURL: `${location.origin}/gateway`, bearer } // model calls and generated images, through your backend
});

// One agent turn, in your agent loop, with codesign.tools and codesign.instructions:
await agent.prompt(text, codesign.tools, codesign.instructions);
cesdk.engine.editor.addUndoStep(); // the whole turn is one step of the editor's Undo
```

`@imgly/codesign-sdk/browser` is a preview API: it can still change between releases until its launch.

`bearer` returns a placeholder: the backend drops it and adds the key, and it knows who is signed in from your sign-in
(a cookie, for example). The File menu exports through `codesign.export(…)`, so its files are charged like the
agent's.

## How it fits together

```text
 the person's browser                         your server                    IMG.LY
┌────────────────────────────────┐          ┌──────────────────┐          ┌──────────────────┐
│ the page                       │          │ the backend      │          │                  │
│  CE.SDK editor ◄── the agent   │ /gateway │  holds the       │  + key   │ AI gateway       │
│  (the executor)    loop + chat ├─────────►│  CoDesign key,   ├─────────►│ (models, images) │
│                                │/metering │  checks sign-in  │          │                  │
│  designs: IndexedDB            ├─────────►│  and limits      ├─────────►│ metering         │
└────────────────────────────────┘          └──────────────────┘          │ (export charges) │
                                                                          └──────────────────┘
```

The agent loop, its tools and the executor all run in the page. The page never holds the CoDesign license key: it
sends everything that spends to the backend, on its own origin.

| Piece                          | Here                                                       | In your product                                   |
| ------------------------------ | ---------------------------------------------------------- | ------------------------------------------------- |
| The editor and the chat        | `index.html`, `src/` (`main.ts` starts both)               | your page, your chat, your editor configuration   |
| The agent loop and its tools   | in the page, on the editor's own engine (`src/session.ts`) | the same                                          |
| The styles                     | `skills/` (one folder per style, see `skills/README.md`)   | your brand's rules                                |
| Designs, chats, uploaded files | the browser's IndexedDB and Cache Storage                  | your storage, if designs must follow the person   |
| The backend                    | `server/`: the dev server in development, `npm start` live | your server, or any platform that answers `fetch` |
| Who is signed in               | `server/sign-in.ts`: `DEV_USER` only                       | your sign-in                                      |
| Limits per person              | `server/quota.ts`: everything allowed                      | your limits                                       |

The backend's routes:

| Route                                                                        | What the backend does                                                       |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `/gateway/v1/chat/completions`                                               | the agent's model calls, to IMG.LY's AI gateway with the key                |
| `/gateway/v1/responses`, `/gateway/v1/uploads`                               | generated images, and the images a generation starts from                   |
| `/gateway/v1/models`, `/gateway/v1/models/schema`, `/gateway/v1/responses/…` | the image model catalogue, and a generation's result                        |
| `/metering/grant`                                                            | the editor's license for the signed-in person: short-lived, without the key |
| `/metering/exports/claim`, `confirm`, `cancel`                               | each export's charge, to IMG.LY with the key, before the file is handed out |

`server/backend.ts` is a plain `fetch` handler (`Request` in, `Response` out), so it runs on Node (`server/serve.ts`)
and on any platform that takes one.

## Isolation: where the agent's code runs

The agent edits a design by writing short JavaScript programs against the engine. The page picks where they run:

- **`'none'`** (the default here): on the page itself. They can reach what the page can reach: its storage, and the
  backend with the person's cookie.
- **`'standard'`**: in a sandboxed frame that reaches only the design. Open the page with `?isolation=standard` to
  try it.

Pick `'standard'` before you add a sign-in: a prompt can come from an uploaded image or text, not only from the
person.

## Example styles

A **style** is a folder in `skills/` that the agent reads: a `SKILL.md` with the style's rules, and any files it
needs. The person picks one in the chat's style picker, and while it is picked, every message carries its rules. The
kit ships one style as an example of what a style can look like:

- **Photobook** (`skills/photobook/`): a square photobook of the person's own photos, in chapters by their dates and
  places, with a map page when the photos carry GPS, and an index of every photo. Every word on a page comes from a
  photo or from what the person wrote. The first start downloads about 13 MB of public-domain map data (Natural
  Earth) into `.cache/` for its maps; later starts work offline.

To add your own, create a folder under `skills/` with a `SKILL.md` that starts with a `name` and a `description`. It
appears in the picker; no code changes. Keep the rules short, since they go with every message. `skills/README.md`
describes the format.

## What it costs

- **Model calls and generated images** are paid in IMG.LY AI credits on the CoDesign license key, through IMG.LY's AI
  gateway. Under each reply the chat shows the call's cost at list price (`est. $0.20`), and the design card its
  total. That is an estimate; your bill is what IMG.LY charges.
- **Exports** (PNG and PDF, from the agent or the File menu) are charged to the same key. The executor in the page
  asks your backend to claim each file before it hands it out, and confirms it after. Saving the design (`.imgly`),
  editing and previews are free.
- **Your balance** is in your [CoDesign dashboard](https://codesign.co/dashboard/credit-balance), where you sign in
  with your IMG.LY account. For prices, [contact sales](https://img.ly/forms/contact-sales/).

## Exports from the editor are billed

Every image and PDF export is charged. The kit's editor makes its exports through `codesign.export`, the same path as the
agent's.

`src/editor-exports.ts` replaces CE.SDK's three export actions (`exportDesign`, `saveScene`, `exportScene`) after the
editor is set up. The default buttons and shortcuts (Mod+S, Mod+Shift+S) are billed too. Register the overrides after
your editor plugins, or the plugins' own actions replace them.

Export options such as print marks, target size or JPEG quality are ignored by these overrides today.

Your own buttons must call `codesign.export(...)`. `engine.block.export` and `cesdk.utils.export` are not billed.
The `.imgly` file is not charged.

## What to know

- **One design at a time.** "New design" keeps the open one; "Your designs" lists the designs kept in this browser,
  and opens one with its chat. They are kept per CE.SDK version: after an editor upgrade, older ones are not listed.

## Deploy it

First replace the sign-in (see **What to replace before shipping**) and leave `DEV_USER` empty: without a sign-in,
every route answers 401, and with `DEV_USER` set, `npm start` refuses any address but this machine's.

Build the page so it asks the backend for the editor's license instead of carrying a key, then start the server:

```sh
VITE_CESDK_LICENSE= VITE_BILLING_PROXY_URL=/metering npm run build
npm run build:server
IMGLY_GATEWAY_API_KEY=… HOST=0.0.0.0 PORT=8080 npm start
```

`npm start` serves `dist/` and the backend's routes on one origin, and reads `.env` when there is one. Put it behind
HTTPS. The backend answers only requests from a page on its own host. When a proxy in front of it changes the host,
list your site's origin in `ALLOWED_ORIGINS` (for example `https://design.example.com`).

| Variable                 | Read by          | Value                                                               |
| ------------------------ | ---------------- | ------------------------------------------------------------------- |
| `VITE_BILLING_PROXY_URL` | the page's build | `/metering`: the editor gets its license from the backend           |
| `VITE_CESDK_LICENSE`     | the page's build | empty live (set one or the other, never both)                       |
| `IMGLY_GATEWAY_API_KEY`  | the backend      | the CoDesign license key                                            |
| `HOST`, `PORT`           | `npm start`      | the address to listen on (default `127.0.0.1` and `8080`)           |
| `ALLOWED_ORIGINS`        | the backend      | your site's origins, comma-separated, when a proxy changes the host |
| `SITE_DIR`               | `npm start`      | the page's build (default `dist`)                                   |
| `DEV_USER`               | the backend      | empty live: see below                                               |

Tell IMG.LY your site's domain when you get the CoDesign license key: the editor's license that `/metering/grant`
hands out works only on the domains the key names.

## What to replace before shipping

- **Sign-in.** Replace `userOf` in `server/sign-in.ts`, for example by reading your session cookie. As shipped it
  signs nobody in, so every route answers 401, unless `DEV_USER` is set, which signs everybody in as that one person.
  With `DEV_USER` set, `npm start` listens only on this machine's own address (`127.0.0.1`, `localhost`, `::1`).
  `npm run dev -- --host` refuses to start, because the dev server always sets `DEV_USER` (`dev` when empty). Never use it behind a proxy: a proxy that adds `Forwarded` or `X-Forwarded-For` is
  detected, but one that adds neither makes every visitor `DEV_USER`.
- **Limits.** `allow` in `server/quota.ts` is asked before each model call, image and export. Count them per person
  there, and refuse past your limit.
- **Isolation.** Switch to `'standard'` (see above).
- **Storage.** Designs and chats stay in the person's browser. Keep them on your servers if they must follow the
  person to another device.

## License

IMG.LY's license, the same as the CoDesign SDK's: see `LICENSE.md`.
