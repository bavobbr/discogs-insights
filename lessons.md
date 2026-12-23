# Building Vinyl Pulse: Interface-Driven Development and Eight Hard API Problems

> Designing the UI before writing a single line of backend code: using Google Stitch and the Antigravity IDE

---

## Part 1: Design-First Approach

### Usually I build data-first

The conventional build sequence is to wire up the API, get data flowing, then figure out how to display it. The result is an interface shaped by the data model.

Vinyl Pulse was built the other way around. **The interface comes first. The data is injected into it afterwards.** This approach called interface-driven development changes which decisions happen early and which ones are deferred.

---

### Step 1 — Define the Aesthetic in Google Stitch

Before any code was written, I used [Google Stitch](https://stitch.google.com) to define the product's visual language and generate screen mockups for each use case. Stitch is a generative UI tool: you describe an aesthetic, iterate on screens rapidly, and export a complete design package all without writing a single line of code.

The creative brief was specific: a **"Modern Analog"** aesthetic, inspired by the tactile ritual of handling vinyl. Not a typical data dashboard. Something closer to a premium editorial magazine that happens to be interactive.

The design guidelines that emerged was concrete and opinionated. A few rules from the exported spec:

> *"Standard 1px borders are strictly prohibited. Boundaries between sections must be defined solely through tonal shifts."*

> *"Don't use pure white. Always use `on_surface` (#E5E2E1) to maintain the 'Paper Off-White' warmth."*

> *"Don't use rounded corners larger than `lg` for main containers. The aesthetic is architectural and crisp, not bubbly."*

Six screens were designed this way, each covering a distinct use case:

| Screen | Purpose |
|--------|---------|
| `record_collection` | Main collection overview |
| `decade_heatmap` | Decade distribution visualization |
| `genre_sunburst` | Genre & style breakdown drill-down |
| `vault` | Vault / deep record analytics |
| `wrapped_card` | Individual record detail overlay |

Each exported screen folder contained three artefacts: a **`screen.png`** (rendered mockup), a **`code.html`** (self-contained static implementation), and where applicable a **`DESIGN.md`** (the full design system specification with colour tokens, typography rules, and component guidelines).

---

### Step 2 — Import Into the IDE and Generate Real Components

The Stitch exports were committed directly to the repository under `design/stitch/`. The Antigravity IDE was then given these assets as context and asked to produce production-quality **Next.js + Tailwind components** that matched the aesthetic.

This is no longer random design prompting as it is handing over a specified brief. The IDE can read the exact colour values, typography rules, and component constraints from `DESIGN.md`, reference the `screen.png` to verify visual intent, and use the `code.html` as a structural baseline to cross-reference against.

```mermaid
flowchart LR
    A["Google Stitch Aesthetic + Use Cases"] --> B["Export Package: screen.png + code.html + DESIGN.md"]
    B --> C["copy design folder in repository"]
    C --> D["Antigravity IDE analyses all three artefacts"]
    D --> E["Next.js + Tailwind Components"]
    E --> F["UI Shell - Fully styled, no real data"]
```

The result: a fully navigable application with all pages, layouts, navigation, and visual components in place before a single Discogs API call exists.

---

### Step 3 — Inject the Data

With the UI shell complete, the Discogs integration was built as a separate concern and plugged into the existing component contracts.

This is where the design-first approach pays its dividend. Because every component was designed before the data existed, each one had already resolved its own edge cases: what does it look like when data hasn't loaded yet? What does it show when a value is missing? These weren't afterthoughts, they were solved in Stitch design documents, before the first API call was written.

A component like `Vault` was already rendering album art placeholders, rank indicators, and stat slots. Wiring it to live data meant passing real props into an interface that already knew how to handle them including the `undefined` state before data arrives.

---

### Why This Order Matters

Starting from the interface **front-loads design decisions**. By the time the API integration begins, there are no open questions about layout, typography, colour, or interaction model. Those have been resolved in Stitch before a single line of React was written.

The tradeoff is that you need a sufficiently detailed design spec for this to work. Vague mockups produce vague components. The Stitch-generated `DESIGN.md` with explicit prohibitions, named colour tokens, and typographic hierarchy rules was precise enough to build from directly. The Gemini AI in Google Stitch knows the process and pitfalls, so it produces a solid foundation.

```mermaid
flowchart TD
    subgraph "Data-First"
        direction TB
        DA["API → Data Model"] --> DB["Shape UI around data"]
        DB --> DC["Design decisions based on data"]
    end

    subgraph "Interface-First"
        direction TB
        IA["Design System and Screen Mockups"] --> IB["UI Components"]
        IB --> IC["Data Layer developed to serve the UI"]
    end

    style DA fill:#2a2a2a,color:#aaa
    style DB fill:#2a2a2a,color:#aaa
    style DC fill:#2a2a2a,color:#888
    style IA fill:#1a1a1a,color:#E5E2E1
    style IB fill:#FF4F00,color:#000
    style IC fill:#1a1a1a,color:#E5E2E1
```

---

## Part 2: Problems in the API Integration

Once the UI is in place, the Discogs integration introduces a set of genuine architectural challenges. The API is powerful but heavily **rate-limited**, the data model has some non-obvious inconsistencies, and building a multi-user experience on top of it requires careful thinking about caching, identity, and progressive loading.

---

### 1. Rate Limiting Across Concurrent Requests

Discogs allows about 60 requests per minute from one internet address. The naive assumption is that you can manage this with client-side delays, but two tabs or two visitors know nothing about each other. The next idea, a queue on the server, does not work on a serverless platform like Vercel either: every function instance has its own memory, and a function that waits in line costs money while doing nothing.

The solution splits the job. **The browser waits, the server only says yes or no.**

- **In the browser**, a single queue spaces all Discogs calls 1.2 seconds apart.
- **On the server**, every Discogs account has one turn per second. A request that comes while the turn is taken is refused at once, with the time to wait. The browser then tries again, up to 25 times.

```mermaid
flowchart TD
    A["Browser queue (visitor A)"] --> G{"Is the turn free?"}
    B["Browser queue (visitor B)"] --> G
    G --> |"Yes: take it for 1 second"| API["Discogs API"]
    G --> |"No: 429, try again in 1 second"| W["Browser waits"]
    W --> G

    style G fill:#FF4F00,color:#000
    style W fill:#1a1a1a,color:#E5E2E1
    style API fill:#1a1a1a,color:#E5E2E1
```

The turns live in Redis, so all instances see the same ones. The first version had a classic mistake: it read the time of the last request, and then wrote the new one. In a simulation with seven visitors, a quarter of the requests slipped through together, because they all read before anyone wrote. Taking a turn is now a single Redis command that only succeeds if nobody has it (`SET … NX PX 1000`).

One assumption turned out to be wrong: that every logged-in user has their own limit at Discogs. Discogs counts per internet address, so everyone whose requests leave from the same server shares one, whatever account they use. The turns per account keep each account polite, but several accounts can still go over the limit together. Trying again catches that.

Calling Discogs straight from the browser would give every visitor their own limit. But Discogs asks for a login on every request, also for public data, and the keys for that cannot be in a browser. A server that only signs the requests, and lets the browser send them, might solve it. That is untested, and not worth it while few people visit at the same time.

---

### 2. Progressive Collection Loading without blocking the UI

A large Discogs collection cannot be fetched in one server-side call, as it would time out. But showing a spinner until everything loads is equally unacceptable. The solution is a **three-phase pipeline** that delivers usable data immediately and enriches it in the background.

```mermaid
sequenceDiagram
    participant Browser
    participant Server
    participant Discogs

    Browser->>Server: Page request
    Server->>Discogs: Fetch page 1 (50 records, single api call)
    Discogs-->>Server: 50 records
    Server-->>Browser: Render with real data ✅

    Note over Browser: Page live and interactive

    Browser->>Server: Sync page 2, 3, 4...
    Server->>Discogs: Fetch remaining pages
    Discogs-->>Server: Batches of 50
    Server-->>Browser: Append to state (and update progress bar)

    Note over Browser: Collection complete

    Browser->>Server: Enrich record details (async in background)
    Server->>Discogs: Per-record master and detail lookups
    Discogs-->>Server: Original release years and details
    Server-->>Browser: Silently updates detailed data
```

Phase 3 runs as a completely silent fire-and-forget process. The user browses normally while original release years etc are resolved in the background.

---

### 3. The `localStorage` Quota

To avoid hitting the back-end with hundreds of requests for each page refresh, we **cache the data locally**. Xaching raw API responses for offline-speed page refreshes is straightforward until a large collection silently starts throwing `QuotaExceededError` as the browser's 5MB storage limit is hit.

The architectural fix has two parts:

**Scrub at the source.** Rather than caching the full API response (15 to 50KB per record, including tracklists, credits, and image arrays), extract only the fields the UI actually needs before committing anything to storage. The difference is roughly 100 bytes vs 50KB per record, three orders of magnitude.

**Case Study: The Imprint.** For label and geographical analytics, we fetch detailed release data. A single label object in the Discogs API can be massive. By scrubbing this down to just the `name`, `catno`, and `country` before storage, we can visualize the distribution of hundreds of labels across a global map without ever approaching the 5MB limit.

**Give everything an age.** Data without a fetch time can only be kept forever or thrown away completely. Every entry stores when it came from Discogs, and one file (`cachePolicy.ts`) decides how old each kind may get, in the browser and on the server. Failed requests are never stored: a failure saved as "no year" stays wrong for a month.

**Do not pace what is free.** Spacing out all requests kept the app within the rate limit, but also made visitors wait 20 minutes for data the server already had. Cached data is now fetched in bulk, and only real Discogs calls are spaced out.

**Partition into separate keys.** Each data type (collection, vault metadata, master years, price details) lives in its own storage key. This allows partial recovery — if vault metadata overflows, the core collection remains intact.

---

### 4. OAuth Session Transitions With Stale Client Cache

The app runs in three modes simultaneously: a demo mode (Personal Access Token, default collection), a username mode (the same token, someone's public collection, see problem 7) and a logged-in mode (OAuth, personal collection). The hard problem: when a user switches to their own collection after browsing the demo, the client-side cache contains the wrong user's data.

The solution is a **session fingerprint check on every mount**. The client calls a `/api/auth/me` endpoint to get the server's authoritative identity, compares it against a stored username fingerprint in `localStorage`, and wipes the cached collection if there is any mismatch. The cheapest prices go too, because Discogs gives them in the currency of whoever asks. Price suggestions and original years are the same for everyone, so those stay.

```mermaid
sequenceDiagram
    participant Browser
    participant Server

    Browser->>Server: GET /api/auth/me
    Server-->>Browser: { authenticated: true, username: "alice" }
    Browser->>Browser: Compare against localStorage fingerprint
    alt Fingerprint matches
        Browser->>Browser: Load cached data
    else Mismatch (login/logout/switch)
        Browser->>Browser: Wipe the cached collection
        Browser->>Server: Begin fresh sync for new identity
    end
```

OAuth tokens themselves are stored exclusively in **HTTP-only cookies** inaccessible to browser JavaScript. The `/api/auth/me` endpoint is the only channel through which the client can discover the authenticated identity, ensuring tokens are never exposed to client-side code.

---

### 5. Pressing Year vs. Original Release Year

The Discogs collection API returns a `year` field on each release, but this is the **pressing year**, not the year the music was originally created. A 2023 reissue of a 1972 classic reads as a 2020s decade record. For a Decade Heatmap, this produces entirely wrong distributions.

Discogs solves this at the data level through **Master Releases**: canonical entries that group all pressings of the same recording and carry the original release year. Each collection item links to its master via `master_id`.

```mermaid
flowchart TD
    R["Collection Release year: 2023 (pressing)"] --> M{"Has master_id?"}
    M -- Yes --> MR["Master Record year: 1972 (original)"]
    M -- No --> PY["Use pressing year as fallback"]
    MR --> DH["Decade Heatmap → 1970s"]
    PY --> DH2["Decade Heatmap → 2020s (best available)"]

    style MR fill:#FF4F00,color:#000
    style DH fill:#1a1a1a,color:#76D6D5
```

Master records are cached at the server level for 30 days. Original release years are immutable facts that never need to be re-fetched. The enrichment runs in the background (phase 3 of the sync pipeline) with no UI impact.

---

### 6. One Request Per Record, No Batching — Streaming the Results

The Vault page ranks the collection by market value: highest-priced records first, with community want/have ratios and current marketplace prices. That takes a call to `/releases/{id}` for every record, sometimes followed by one to `/marketplace/price_suggestions/{id}` (see problem 8), and there is no batch endpoint for either.

For 300 records at 1.2 seconds per call (the pace of the browser queue), this is an operation of six to eight minutes. The architectural response is to treat this as a **streaming problem**.

```mermaid
sequenceDiagram
    participant UI as Vault UI
    participant Ctx as Context (State)
    participant API as Internal API

    UI->>Ctx: Mount — show partial rankings
    loop For each record ID in collection
        Ctx->>API: GET /api/discogs/release/:id
        API-->>Ctx: Details (cheapest copy, community stats)
        opt The price is high, or nobody is selling
            Ctx->>API: GET /api/discogs/price/:id
            API-->>Ctx: Discogs' suggestions
        end
        Ctx-->>UI: State update (ranking adjusts live)
        Note over UI: Component fills in: price + ratio + rating
    end
    Ctx-->>UI: All records scanned ✅
```

Each result is written to shared React context state the moment it arrives. Components that depend on that state re-render automatically so the Vault ranking is live and self-correcting throughout the scan. Records render as complete usable cards from the start, with stat slots populating as each fetch resolves.

A subtle **Archive Integrity Meter** a progress bar embedded in the page header with a shimmer animation while active communicates the scan progress without blocking interaction. A floating toast mirrors this for users who have scrolled past the header. On return visits, the per-record skip guard means already-cached records are counted but not re-fetched, completing the scan in seconds.

---

### 7. A Login That Cannot Be Read-Only

The app only reads, and said so. But Discogs' OAuth has no permission levels: whoever approves an app gives it full access to their account, including their inventory and orders. "Read-only" was a promise that nobody could check. That is a lot to ask from someone who sells on Discogs, in return for some charts.

The way out was to **stop asking for access**. A collection that is public on Discogs can be read with the site's own token, so a username is enough. The login remains for private collections, and says plainly what it gives away.

That one change touched more than the login screen:

- **Identity became two questions.** "Whose collection is this?" and "Who is asking Discogs?" used to have the same answer. Now they differ, and the currency follows the second one.
- **The rate limit is shared.** Everyone without a login takes turns on the site's own account, at one request per second. Visitors who are refused wait a slightly random time, or they would all come back at the same moment and be refused together again.
- **Some data is only for the owner.** Discogs' estimate of a collection's value is refused for anyone else, so the app calculates its own (see problem 8).

---

### 8. What Is a Record Worth?

Discogs knows: every release has a page with its sales history. But that history is not in the API, so an app has to do with two other numbers.

**The cheapest copy for sale** comes with the release details, so it is free. The Vault started with that. But an asking price is not a sale. Some sellers just try their luck: for one record in the test collection the cheapest copy was €186, while Discogs suggests €41 for a Very Good Plus one. Others ask next to nothing: *Atom Heart Mother* counted for €1.50.

**The price suggestions** looked like the better source, with a price for every condition. So the Vault switched to Near Mint, at the cost of a second request for each record. It was a mistake that looked like an improvement. Next to six real sales histories, the Near Mint price was on average almost twice what people paid. The suggestions turned out to be fixed percentages of a single amount, close to the highest price ever paid.

The lesson was to **compare with reality before building**. Six medians, looked up by hand, said more than all the reasoning before it. They also showed that no formula gets a single record right, so doubling the number of requests for one was not worth it.

The Vault now uses the cheapest copy, and the suggestions only as a brake:

- Up to €30, the cheapest copy counts as it is. A silly price there hardly changes the total or the ranking.
- Above €30 the suggestion is looked up. A copy that costs more than the one for Very Good Plus counts for that suggestion.
- When nobody is selling, the suggestion for Very Good counts.

On 193 records, that needed a check for one in five that were for sale, and came within 3% of checking all of them.

One catch: Discogs only gives suggestions to accounts with seller settings. That is why the server always asks as the site's own account, even for people who are logged in. The suggestions come in that account's currency, so prices in another currency are not checked.

---


## The Thread Connecting All Eight

These eight problems don't exist in isolation. The **rate limiter** controls the cadence of the vault scan. The **vault scan** goes record by record because there is no batch endpoint. Each result **streams into shared state**, immediately updating the UI. The **session fingerprint** ensures the cache belongs to the right user. The **data scrubbing** from problem 3 is what makes caching hundreds of per-record responses feasible in the browser at all. And the **master year enrichment** from problem 5 runs on the same pipeline and rate limiter as the vault scan.


```mermaid
flowchart LR
    RL["Rate Limiter"] --> PS["Progressive Sync"]
    PS --> SC["Data Scrubbing"]
    SC --> LS["localStorage"]
    SF["Session Fingerprint"] --> LS
    LS --> MY["Master Years"]
    LS --> VS["Vault Streaming"]
    RL --> VS
    MY --> DH["Decade Heatmap"]
    VS --> VU["Vault Rankings"]

```

The biggest takeaway when building on top of a rate-limited consumer API: **design for the latency of the data, not the latency of the network.** The HTTP round-trip is fast. Building a complete, enriched, correctly attributed picture of a large collection takes minutes of quiet background work. The craft is in making that feel invisible.

---

*Vinyl Pulse source code: [github.com/bavobbr/discogs-insights](https://github.com/bavobbr/discogs-insights)*
