# Direct Casts Viewer

A privacy-first, 100% client-side web client for viewing exported Farcaster / Direct Casts message archives (`.zip` or extracted folders).

Nothing is uploaded to any server — all unzipping, `_chat.txt` parsing, identity detection, and full-text search happen locally in your browser.

## Features

- **Import `.zip` or folder**: Drag and drop your exported archive (e.g., `/direct-casts/inbox/@balajis.eth (268438-37)/_chat.txt`) or select a file/folder.
- **Inbox & Request folders**: Automatically groups conversations by folder (`inbox`, `request`, `archived`, etc.).
- **Smart Identity Detection**: Enter your FID (e.g., `268438`) or `@handle` (e.g., `@cashlessman.eth`), or let the viewer auto-detect which messages are yours so sent messages align on the right.
- **UTC ↔ Local Time Toggle**: Parses UTC timestamps (`Times are in UTC.`) and lets you switch between local time and UTC anytime.
- **Full-Text Search**: Search across all threads or jump through matches inside a single conversation.
- **Raw View & Markdown Export**: Inspect the original `_chat.txt` or export any conversation to `.md`.
- **Media Support**: Automatically displays images/media located alongside `_chat.txt` inside a conversation folder.

## Expected Archive Format

```text
direct-casts/
├── inbox/
│   └── @balajis.eth (268438-37)/
│       └── _chat.txt
└── request/
    └── @someone.eth (268438-999)/
        └── _chat.txt
```

Example `_chat.txt`:

```text
[2026-12-09, 10:15:42] @cashlessman.eth: test
Times are in UTC.
```

## Development

```bash
npm install
npm run dev
```

## Scripts

- `npm run dev` — Start Vite development server
- `npm run build` — Typecheck and build production bundle to `dist/`
- `npm run preview` — Preview production build locally
- `npm test` — Run unit tests with Vitest

## Hosting (Easypanel / Docker)

The repository includes a multi-stage [`Dockerfile`](./Dockerfile) that builds the static bundle and serves it via Nginx on port `80`:

1. Create a new **App** service in Easypanel.
2. Under **Source → GitHub**, select `sah-ban/direct-casts-viewer` (`main` branch).
3. Under **Build**, choose **Dockerfile** (`Dockerfile` at repo root).
4. Under **Domains**, add your domain pointing to port **`80`** (HTTPS enabled).
5. Click **Deploy**.

## License

[MIT](./LICENSE)
