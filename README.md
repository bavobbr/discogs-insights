# Vinyl Pulse (Discogs Insights)

A progressive web application (PWA) built to analyze, visualize, and explore your Discogs vinyl collection with a premium, data-driven aesthetic.

🌐 **Live Demo**: [vinyl-pulse.app](https://vinyl-pulse.app)

---

## 🚀 Tech Stack

| Category | Technology |
|----------|-----------|
| **Framework** | [Next.js 16](https://nextjs.org/) (App Router) |
| **Library** | [React 19](https://react.dev/) |
| **Language** | [TypeScript](https://www.typescriptlang.org/) |
| **Styling** | [Tailwind CSS 4](https://tailwindcss.com/) (theme in `src/app/globals.css`) |
| **Data Source** | [Discogs API](https://www.discogs.com/developers) |
| **Auth** | None needed for public collections, Discogs OAuth 1.0a for private ones |
| **Deployment** | [Vercel](https://vercel.com) |
| **Analytics** | [Vercel Analytics](https://vercel.com/analytics), Google Analytics |
| **Tooling** | ESLint, PostCSS, [Playwright](https://playwright.dev/) |
| **Generative AI** | [Google Gemini 3.5 Flash-Lite / gemini-3.1-flash-lite-image](https://ai.google.dev/) (Text & Images) |
| **Storage** | [Vercel KV](https://vercel.com/storage/kv) (shared cache, rate limits, personas) · [Vercel Blob](https://vercel.com/storage/blob) (images) |

---

## ✨ Features

### 🔐 Your Own Collection
Three ways in. `/api/auth/me` tells the browser which one applies.

| | Whose records | How Discogs is asked | What is kept |
|---|---|---|---|
| **Demo** | The collection of `DISCOGS_USERNAME` | The site's own token | Nothing |
| **Username** | Anyone whose collection is public on Discogs | The site's own token | The name, in an HTTP-only cookie |
| **Login** | The user's own, also when it is private | The user's OAuth 1.0a token | The token, in an encrypted HTTP-only cookie |

- **Username first**: it is the way in we offer first, because it needs no access to anyone's account. A name that is misspelled, private or has no records is explained where it was typed.
- **Honest about the login**: Discogs has no read-only login, it always gives full access. The app only reads, and says so where people log in. After logging out it links to the page on Discogs where the access can be removed.
- **Clearly a demo**: every page tells guests whose records they are looking at. Seeing your own leads back to the page you were on. The name shown is `DEMO_OWNER` in `src/lib/demo.ts`: change it together with `DISCOGS_USERNAME`.
- **Long logins**: every visit extends the login (up to 400 days), because each new login adds an entry to the user's authorized applications on Discogs. Tokens never reach the browser's JavaScript. The cookie is encrypted with a key made from `DISCOGS_CONSUMER_SECRET`, so nobody can put another username in it. Cookies from before December 2026 were not: Discogs is asked whose they are, and they are replaced without a new login.
- A login that was cancelled, failed or revoked, or a collection that is no longer public, returns to the demo with a message.

### ⚡ Pulse Sync Engine
- A custom background synchronization engine that **batch-fetches** your Discogs collection in real-time with live progress tracking in the nav bar.
- A return visit checks for changes with a single request; Refresh downloads the whole collection again.
- A **lean data-scrubbing strategy** prevents `localStorage` quota overflows for large collections.

### 📅 Original Release Year Enrichment
- Fetches **Discogs Master Records** to resolve the original release year for re-issues.
- Stores enriched year data in sync context so visualizations reflect when music was *created*, not when your pressing was manufactured.
- Rate limiting is handled by the client-side request queue (`clientRateLimiter.ts`), which paces all Discogs API calls across collection sync, master lookups, and vault enrichment.

### 🗄️ The Vault
A dedicated analytics page for deep-diving into the most significant records in your collection:
- **Collection Total** — What the cheapest copies for sale cost today, added up. A price above €30 is checked first: if it is higher than Discogs' suggestion for a Very Good Plus copy, it counts for that suggestion. When nobody is selling, the suggestion for Very Good counts. The rule is in `src/lib/value.ts`. It works without a login. Discogs' own estimate is not used, because only the owner can see it.
- **The Grails** — Your highest-value records by the same rule, ranked in a premium pedestal layout.
- **Most Coveted** — Records with the highest want/have community ratio.
- **Hidden Gems** — Personal 5-star favorites that are rare in the wild (low "have" count).
- **Archive Integrity Meter** — Live progress bar tracking how many records have been deep-scanned. Each record takes one request, and about one in four a second one to check the price, so a first scan of 500 records takes about 13 minutes. The page fills in along the way.

### 🎨 Sonic Persona (AI Insights)
An immersive, AI-driven analysis of your musical "soul" based on your latest record acquisitions:
- **Incisive Critique** — Uses **Gemini 3.5 Flash-Lite** to generate a sharp, poetic, and professional-critic-toned musical persona (e.g., *"The Belgian Post-Punk Architect"*). The prompt style is modeled on Pitchfork/The Wire editorial voice — no conversational filler.
- **Asks First** — Nothing is sent to Gemini until the visitor presses *Create my persona*. The page says what is sent: artists, titles, genres and styles, never the Discogs username.
- **Dynamic Avatars** — Generates unique masculine and feminine avatars matching your persona's vibe using **gemini-3.1-flash-lite-image**. Image generation includes automatic retry with a minimal safe fallback prompt if the primary AI-generated prompt is refused.
- **Micro-Scenes** — Identifies 3 hyper-specific sub-genres or "scenes" in your collection, each with a signature record.
- **Two-Phase Generation** — Text analysis (fast, returned immediately) and image generation (parallel, separate request) are decoupled so the UI can render persona text while avatars load.
- **Cloud Persistence** — In production, persona JSON is stored in **Vercel KV** (7-day TTL) and avatar images in **Vercel Blob** (public CDN URLs with random names, so they do not reveal whose they are). In local development the same data falls back to `data/persona/*.json` and `public/images/persona/cache/`.
- **1-Hour Cooldown** — Built-in rate limiting ensures the AI doesn't over-analyze your soul too frequently.
- **Limits on New Personas** — 5 an hour for each internet address, and `PERSONA_DAILY_LIMIT` a day for everyone together. Portraits are made once per persona. Addresses are only stored as a keyed hash, for an hour.

### 🏷️ The Imprint (Label Analytics)
- A visualization of your collection's **record label distribution** and **geographical pressing origins**.
- Surfaces the top pressing countries in your collection with a geographic breakdown and label-specific heatmaps.
- Optimized via **data scrubbing** to maintain rich insights within `localStorage` limits.
- Embedded within the Vault page as a dedicated analytics section.

### 📊 Visualizations

| Page | Description |
|------|-------------|
| **Decade Heatmap** | A tactile, art-focused view of your collection's distribution across decades. Uses original release years where available. |
| **Then & Now** | How your taste moved: the original decades of the music you added, year by year. Also the years between the music and your pressing of it, and the round birthdays in your crates. Uses the synced collection and original release years only, so it costs no extra Discogs requests. |
| **Genre Matrix** | A deep-drill visualization to explore styles within your favorite genres via an interactive sunburst-style matrix. Features seamless navigation across genres and sub-styles. |

### 🔎 Search
- Find records on the homepage by artist, title or label, and filter by genre and original decade. Works on the synced collection, so it costs no Discogs requests.

### ⌨️ Keyboard
- Everything works without a mouse: `Tab` and `Enter` to open, `←` `→` to flip through a crate, `Esc` to close or go back, `/` to search.

### 📦 Infinite Scroll Collection
- Seamlessly browse your entire record crate with automatic pagination.
- Smooth scroll-to-load, no "load more" button needed.

### 🎛️ Interactive Overlays
- **Record Detail Overlay**: In-depth release information, with the cheapest copy for sale and a link to the sales history on Discogs. That history is not in the API.
- **Crate Digging Overlay**: An immersive 3D flip-card experience to browse records by decade.

---

## 📂 Project Structure

```text
├── design/                 # Design documentation and specs (excluded from Git)
├── public/                 # Static assets (fonts, icons, manifest)
└── src/
    ├── app/                # Next.js App Router pages and layouts
    │   ├── api/
    │   │   ├── auth/       # OAuth 1.0a routes (login, callback, logout, me) and username, for public collections
    │   │   ├── discogs/
    │   │   │   ├── cached/             # Bulk lookup in the server cache
    │   │   │   ├── master/[id]/        # Master release year lookup
    │   │   │   ├── price/[id]/         # Discogs' price suggestions, to check high prices
    │   │   │   ├── release/[id]/       # Want/have, country and cheapest copy for sale
    │   │   │   └── sync/               # Collection sync endpoint
    │   │   ├── og/         # Share images
    │   │   └── persona/
    │   │       ├── route.ts            # AI text persona generation (Gemini 3.5 Flash-Lite)
    │   │       └── images/             # AI avatar image generation (gemini-3.1-flash-lite-image)
    │   ├── artists/        # "Top Artists" ranking page
    │   ├── decades/        # "Decade Heatmap" visualization page
    │   ├── then-and-now/   # "Then & Now" taste and time travel page
    │   ├── genre/          # "Genre Matrix" drill-down page
    │   ├── persona/        # "Sonic Persona" AI dashboard
    │   ├── vault/          # "The Vault" private archive page
    │   ├── globals.css     # Global styles and Tailwind directives
    │   ├── layout.tsx      # Root application layout
    │   └── page.tsx        # Homepage / Collection dashboard
    │
    ├── components/         # Reusable React components
    │   ├── analytics/      # Analytics sections (ImprintAnalytics)
    │   ├── layout/         # Navigation (TopAppBar, BottomNavBar)
    │   ├── ui/             # Interactive elements (Overlays, Cards, Grids, ConnectForm, DemoNote)
    │   └── visualizations/ # Data viz (DecadeHeatmap, GenreStyleMatrix, TasteShift, VaultPedestal)
    │
    ├── context/
    │   └── DiscogsSyncContext.tsx  # Global sync engine, whose collection it is, vault details and prices
    │
    └── lib/
        ├── discogs.ts            # Discogs API wrapper and data processing
        ├── timeline.ts           # Taste per year, reissue gaps and anniversaries (Then & Now)
        ├── value.ts              # What a record counts for in the Vault
        ├── search.ts             # Search and filters on the homepage
        ├── session.ts            # Who is visiting: the login or username cookie
        ├── sessionCookie.ts      # Encrypts the login cookie
        ├── shareImage.tsx        # The images in link previews and shared personas
        ├── limits.ts             # Limits on new personas, per visitor and per day
        ├── newestRecords.ts      # Records for a persona, fetched by the server
        ├── demo.ts               # Name of the demo's owner, and where to return after connecting
        ├── oauth.ts              # OAuth 1.0a helpers (request/access token, identity)
        ├── accountCurrency.ts    # Currency of the cheapest copy for sale, per account
        ├── analytics.ts          # Google Analytics events, without personal data
        ├── cachePolicy.ts        # Maximum age of every kind of Discogs data, for browser and server
        ├── browserCache.ts       # What the browser remembers between visits (localStorage)
        ├── discogsCache.ts       # Server cache shared by all visitors (KV)
        ├── kv.ts                 # Key-value store client (Upstash Redis)
        ├── rateLimiter.ts        # Server-side fast-fail rate limit guard (Vercel KV in prod, in-memory in dev)
        ├── clientRateLimiter.ts  # Client-side request queue — paces all Discogs API calls at ~50 req/min
        └── personaStorage.ts     # Persona persistence abstraction (Vercel KV + Blob in prod, filesystem in dev)
```

---

## 🧪 Testing

Requires Node 22 or later. On first use, install the test browser with `npx playwright install chromium`.

| Command | What it does |
|---------|--------------|
| `npm run test:e2e` | Builds the app and tests the main flows in a browser |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript |

The end-to-end tests run the real app and API routes against a small invented collection served by a mock Discogs API (`tests/e2e/`). They need no credentials and never call Discogs or Gemini.

---

## 🏗️ Architecture Notes

### Discogs Rate Limiting (Two-Layer Design)

Discogs enforces a hard limit of ~60 requests/minute. It counts per internet address, not per account. The app handles this with two cooperating layers:

| Layer | Location | Mechanism |
|-------|----------|-----------|
| **Client queue** (`clientRateLimiter.ts`) | Browser | A tab-scoped FIFO queue. Every Discogs fetch call goes through `enqueueDiscogsRequest`, which spaces requests at a minimum 1200ms interval. This is the primary pacing mechanism. |
| **Server guard** (`rateLimiter.ts`) | API routes | A fast-fail check — never sleeps. Every account has one turn per second. A request that comes while the turn is taken throws `RateLimitError`, and the route returns HTTP 429 with a `retryAfterMs` body. The client queue catches this and retries after the suggested delay. |

The server guard does count per account: each logged-in user has their own turns, and requests with the site's own token share them: everything for the demo and for people who only gave a username, and the price checks for everyone. When several of them scan at once, they wait their turn, so a scan takes longer.

So the guard does not enforce Discogs' limit exactly. Requests for different accounts that leave from the same server address add up, and can go over it together. Discogs then answers 429, which is passed on to the browser, and the client queue tries again.

The browser cannot call Discogs itself, although the limit would then be per visitor: Discogs asks for a login on every request, also for public data, and those keys must stay on the server.

In production the server guard keeps the turns in **Vercel KV**, so they are shared across serverless function instances. Taking a turn is a single `SET … NX PX` command: with a separate read and write, requests that arrive together would all find the turn free. In local dev it falls back to a `globalThis` Map.

When Discogs itself answers 429, the server passes that on the same way, and the client waits and retries (up to 25 attempts). Answers from the server cache cost no Discogs request, so the client does not space those out.

Gemini and OAuth calls are **not** routed through the Discogs rate limiter.

### Caching

Discogs data is cached in two places. `cachePolicy.ts` sets how old it may get, for both. Everything is stored with the time it was fetched from Discogs, so the two ages never add up.

| Data | Maximum age | Browser (`browserCache.ts`) | Server (`discogsCache.ts`, KV) |
|------|-------------|------------------------------|--------------------------------|
| Collection | 6 hours | Yes | The demo only; everyone else always gets theirs live |
| Release details (cheapest copy, want/have, country) | 6 hours | Yes | Shared by all users with the same currency |
| Price suggestions | 6 hours | Yes | Shared by everyone: always asked as the site's own account, because Discogs only answers accounts with seller settings |
| Original release years | 30 days | Yes | Shared by all users |

Six hours is the limit in the [Discogs API terms](https://support.discogs.com/hc/en-us/articles/360009334593). Release years are a deliberate exception: they practically never change.

- **Bulk lookup**: `/api/discogs/cached` returns up to 100 cached releases, prices or masters per request and never calls Discogs. Only what is missing goes through the rate-limited queue.
- **Change check**: the collection is fetched newest first. If page 1 and the total count explain the difference with the stored copy, nothing else is downloaded.
- **Consistent pages**: cached guest pages belong to the page 1 they were fetched with and expire together. If the collection changes during a download, it starts over once.
- **How far sharing goes**: details and prices belong to one pressing, and collectors rarely own the same one. The shared cache makes the demo and repeated visits fast, but a new visitor's vault mostly has to be looked up.
- **Only successes are cached**: a failed request is tried again on the next visit.
- Next.js' own fetch cache is not used, and in local development (no KV) only the browser cache is active.

### Analytics and Privacy

Google Analytics gets counts and names of page sections only. Never send it usernames, artists, titles or Discogs ids: together they say what someone owns. `tests/e2e/privacy.spec.ts` guards this, and that Gemini is not called without permission.

### Persona Storage Abstraction

`personaStorage.ts` provides a unified API (`readPersonaData`, `writePersonaData`, `writePersonaImage`) that routes to different backends depending on the environment:

| Asset | Production | Local dev |
|-------|-----------|-----------|
| Persona JSON | Vercel KV (`persona:<key>`, 7-day TTL) | `data/persona/<key>.json` |
| Avatar images | Vercel Blob (`persona/<filename>.png`, public CDN) | `public/images/persona/cache/<filename>.png` |

The key comes from the visitor's own cookies (`getPersonaKey`), never from the request: `v2-demo`, `v2-login-<username>` or `v2-public-<username>`. The last two are kept apart because typing a username proves nothing, and the persona of a login can be about a private collection.

Route handlers import only from `personaStorage.ts` — no direct `fs`, `kv`, or `blob` calls in route files.

### Share Images

They carry the site's name, so nothing on them comes from the address. `/api/og?type=<page>` draws the link preview of a page, with the texts in `shareImage.tsx`; for the persona page that is the demo's persona. `/api/persona/card` draws the visitor's own persona, found through their cookies, for the share button.

### Sonic Persona Generation Pipeline

1. **POST `/api/persona`** — takes nothing from the request: the server knows who asks from the cookies, and gets the 300 newest records from Discogs itself. Sends those, shuffled, to **Gemini 3.5 Flash-Lite** with a `thinkingBudget` of 1500 tokens. Returns the text persona (title, description, micro-scenes, signature record) immediately and saves a partial result to storage.
2. **POST `/api/persona/images`** — answers with the portraits if they were made before, or 409 while they are being made. Otherwise reads the saved `malePrompt`/`femalePrompt` from storage and calls **gemini-3.1-flash-lite-image** in parallel for both avatars. Each generation gets two attempts: first with the AI-generated prompt, then with a minimal safe fallback prompt if the first is refused. Images are stored via `writePersonaImage` and the final record is updated in storage.

---

## 💻 Getting Started

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Create a `.env.local` file in the project root:

```env
# --- Demo / Guest Mode (Personal Access Token) ---
DISCOGS_PAT=your_personal_access_token_here
DISCOGS_USERNAME=your_discogs_username

# --- OAuth (required for "Log in with Discogs", for private collections) ---
DISCOGS_CONSUMER_KEY=your_app_consumer_key
DISCOGS_CONSUMER_SECRET=your_app_consumer_secret
DISCOGS_CALLBACK_URL=http://localhost:3000/api/auth/callback

# --- AI Insights (Google AI Studio) ---
GEMINI_KEY=your_google_ai_studio_api_key

# --- Vercel Storage (production only — omit in local dev to use filesystem fallbacks) ---
# Persona JSON + rate-limit state → Vercel KV
KV_REST_API_URL=your_kv_rest_api_url
KV_REST_API_TOKEN=your_kv_rest_api_token
# Persona avatar images → Vercel Blob
BLOB_READ_WRITE_TOKEN=your_blob_read_write_token

# --- Optional ---
PERSONA_DAILY_LIMIT=100  # Most new personas a day, for everyone together
DEV_LIMIT=500  # Show only the newest records of a collection, up to this many
```

- **PAT**: Obtain from [Discogs Developer Settings](https://www.discogs.com/settings/developers). Use an account with seller settings filled in: Discogs gives price suggestions only to those, in the currency they sell in. That should be euros: prices in any other currency cannot be compared with the €30 limit, so they are not checked. For the same reason, prices are not checked for people who log in with an account in another currency. The demo collection must be public or belong to this account.
- **OAuth credentials**: Register an application at [discogs.com/settings/developers](https://www.discogs.com/settings/developers) to get a Consumer Key/Secret.

### 3. Run the Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## 🚢 Deployment (Vercel)

All API calls are performed server-side (SSR / API routes), so secrets are never exposed to the client.

Set the following environment variables in your **Vercel project settings**:

| Variable | Description |
|----------|-------------|
| `DISCOGS_PAT` | The site's own Personal Access Token: for the demo, public collections and all price suggestions |
| `DISCOGS_USERNAME` | Discogs username of that account; its collection is the demo |
| `DISCOGS_CONSUMER_KEY` | OAuth app consumer key |
| `DISCOGS_CONSUMER_SECRET` | OAuth app consumer secret |
| `DISCOGS_CALLBACK_URL` | Production callback URL, e.g. `https://vinyl-pulse.app/api/auth/callback` |
| `GEMINI_KEY` | Google AI Studio API key (for Sonic Persona text + image generation) |
| `KV_REST_API_URL` | Vercel KV REST endpoint — used for the shared cache, rate limiting state and persona JSON storage |
| `KV_REST_API_TOKEN` | Vercel KV auth token (provisioned automatically when you add a KV store to your project) |
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob token — used to store persona avatar images on the CDN |
| `PERSONA_DAILY_LIMIT` | *(Optional)* The most new personas a day for everyone together, to limit what Gemini can cost. 100 when not set. |
| `DEV_LIMIT` | *(Optional)* The most records to show of a collection, newest first. The pages say so when a collection is cut off. Handy in development, and useful in production too: a browser can store about 3,500 records with their details, and a first scan takes over an hour from about 3,000. |

> **Important**: Remember to add your production callback URL (`https://your-app.vercel.app/api/auth/callback`) to your Discogs application's allowed callback URLs in the developer settings.

---

## 🎨 Design Philosophy

Vinyl Pulse is built around a **premium, tactile, and immersive** aesthetic — the "Pulse" vibe. Key principles:

- **Mobile-First**: Designed for a phone-in-hand record browsing experience, scales elegantly to desktop.
- **Capacitor/Android Ready**: UI avoids browser-only hacks, making it straightforward to wrap as a native Android app.
- **Dark & Alive**: Rich dark palettes with glowing accents (primary orange `#FF4F00`), micro-animations, and glassmorphism surfaces.
- **Data-Driven but Expressive**: Every visualization is built to feel like an art piece, not a dashboard widget.

---

## 📄 License

The code is available under the [MIT License](LICENSE). The bundled Inter and Geist fonts have their own license, the SIL Open Font License. Collection data and cover images come from Discogs and are not covered.
