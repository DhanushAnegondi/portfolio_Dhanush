# v3 component, stack, data-feed and font research

Date: 2026-12-09. Method: fetched each doc page, then the raw shadcn registry JSON (the authoritative source for deps and code), plus `npm view`, GitHub API and live endpoint tests. Anything not verified is marked UNVERIFIED. Nothing in the repo was changed.

Repo baseline (read from files): Next 14.2.33, React 18.3, Tailwind 3.4.19 (`tailwind.config.js`, `@tailwind` directives in `app/globals.css`, 340 lines), `motion` ^12.43, `three` ^0.180, lucide-react, Radix slot/separator, cva, `tailwindcss-animate`, JS (no TS). `components.json`: new-york, `tsx:false`, `css: app/globals.css`, `config: tailwind.config.js`. Components in the registries are TSX; strip types when copying.

## 1. Component table

Legend for "v3 TW / R18": OK = works on Tailwind 3.4 and React 18 as is; ADAPT = works after small edits; NEEDS v4 = relies on Tailwind v4-only features.

| # | Component | Does | Install | Runtime deps | v3 TW / R18 | License | A11y / reduced motion | Adaptation note |
|---|---|---|---|---|---|---|---|---|
| 1 | Vengeance UI logo-slider | Infinite logo marquee, edge blur overlays. Page lists props `logos {src,alt}[]`, but the real source takes `ReactNode[]`. | `npx shadcn@latest add https://raw.githubusercontent.com/Ashutoshx7/VengeanceUI/main/public/r/logo-slider.json` | none (React, `cn`). | OK for classes (no v4 syntax found). Animation CSS (`.logo-slider__*`, keyframes) is NOT in the registry JSON, so the marquee would not animate. UNVERIFIED where it lives (probably the repo's global CSS). | MIT (repo LICENSE, GitHub API). | No `prefers-reduced-motion` handling in the TSX. UNVERIFIED for the CSS. | Do not use the slider. Copy only the per-logo cell idea: `<img class="grayscale brightness-50 hover:grayscale-0 hover:brightness-100 transition">` or, better, inline SVG with `fill` swap. Write a plain static flex/grid. About 15 lines. |
| 2 | Spell UI logos-carousel | Cycles groups of logos with staggered blur/slide in and out every `interval` ms. | `npx shadcn@latest add @spell/logos-carousel` (needs the `@spell` registry namespace) or `https://spell.sh/r/logos-carousel.json` | none (uses `styled-jsx` `<style jsx>`, which Next 14/15/16 supports). | OK on v3/R18. It is a rotator, not a static grid. | MIT (repo xxtomm/spell-ui). | None: no reduced-motion guard, `setInterval` always runs. | Not the right fit (we want all logos visible). Alternative only if we want a rotating row. If used, add `useReducedMotion` to stop the interval. Grayscale/color is not built in, add on children. |
| 3 | Spell UI chart | Hand-rolled SVG line chart with snap-to-point tooltip; `data: number[]`, `labels?: string[]`. | `npx shadcn@latest add @spell/chart` or `https://spell.sh/r/chart.json` | none (no recharts or d3). | OK on v3/R18. Uses `--spell-*` CSS vars and px shadows only. | MIT | Mouse-tracking tooltip. No keyboard focus, no reduced-motion check (only an `animated` prop, default true; set `animated={false}` for reduced motion). | It is a LINE chart. A GitHub contribution graph is a 53x7 heat grid, so this is the wrong shape. Use it only for "contributions per week" (52 points). For the calendar, build a small SVG/CSS grid (about 40 lines) from the feed in section 4a. |
| 4 | Spell UI spotify-card | Card with album art, blurred background, play preview. Takes a Spotify `url`. | `npx shadcn@latest add @spell/spotify-card` or `https://spell.sh/r/spotify-card.json` | `@icons-pack/react-simple-icons`, `spotify-url-info` (server). Needs `app/api/spotify/route.ts`. | OK on v3/R18 (client component, `animate-pulse`, `animate-spin`). | MIT | No reduced-motion handling. Audio element for preview. | `spotify-url-info` scrapes the public embed page. It is unofficial and can break. For a curated rotation, skip the API route: keep track metadata (title, artist, cover, url) in a local file and render the card from that. See 4c. |
| 5 | Spell UI blur-reveal | Per-character blur/rise reveal of a string. Props `delay, speedReveal, speedSegment, inView, once, as`. | `npx shadcn@latest add @spell/blur-reveal` or `https://spell.sh/r/blur-reveal.json` | `motion` (imports `motion/react`, already installed). | OK on v3/R18. | MIT | Has an `sr-only` copy and `aria-hidden` chars (good). No `useReducedMotion`: add one (`if reduce, render plain text`). | Split into characters wrapped in `inline-block` spans. Use on the hero tagline or section titles only. Do not combine with TechText/SplitFlap on the same node. Children must be a string. |
| 6 | SmoothUI animated-list | List with enter/exit/reorder motion (`AnimatePresence`, `layout`), optional timed feed, receding opacity/scale. | `npx smoothui-cli add animated-list` or `npx shadcn@latest add https://smoothui.dev/r/animated-list.json` | `motion`, plus registry dep `smooth-button` (only used when `onItemClick` is set). | OK on v3/R18 once the SmoothButton import is removed (delete the `onItemClick` branch or render your own `<a>`). | MIT (repo educlopez/smoothui). | `useReducedMotion` handled (no scale/translate/stagger). `ul aria-live="polite"`. | Repo feed: pass items from section 4b with `feed={false}` (static, all shown) or `feed` for a drip reveal. `maxVisible` defaults to 5, raise to 8. With `aria-live` and a static feed, set `aria-live="off"` to avoid announcing the whole list. The "receding" opacity reduces contrast of lower rows: set `RECEDE_OPACITY_STEP` low. |
| 7 | SmoothUI content-skeleton | Pulsing placeholder that keeps the child's size, `loading` flag. | `npx smoothui-cli add content-skeleton` / `.../r/content-skeleton.json` | none | OK on v3/R18 (`bg-muted-foreground/20` exists in our config via the shadcn `muted` tokens). | MIT | `aria-busy`. Uses Tailwind `animate-pulse` with no reduced-motion variant: add `motion-reduce:animate-none`. | For "page loading": use `app/loading.js` (Next) with this, and for the feed/chart islands wrap in `<Suspense fallback={<ContentSkeleton/>}>`. The page is mostly static, so a full-page skeleton may flash; use it on the GitHub islands only. |
| 8 | SmoothUI favicon-search | Keyboard combobox search showing each result's favicon, highlights matches. | `npx smoothui-cli add favicon-search` | `motion`, `lucide-react`; registry deps `lib` (animation.ts) and `tokens`. | ADAPT: `tokens` is Tailwind v4 CSS (see section 2). Component itself uses `bg-brand/20`, `useReducedMotion`. Fetches favicons from `google.com/s2/favicons`: third-party request. | MIT | `role=combobox/listbox`, `aria-*`, reduced motion handled. | Low value for a portfolio. Skip unless there is a "search projects" feature. If used, replace the Google favicon URL with local logos (privacy and CSP). |
| 9 | SmoothUI fade-through | Cycles through `phrases[]` with fade, small blur, y offset; stops under reduced motion. | `npx smoothui-cli add fade-through` | `motion` only. | OK on v3/R18. No Tailwind classes at all. | MIT | `useReducedMotion` stops the cycling (shows first phrase), `aria-live="polite"` on the span. | Good for a rotating role line in the hero. Use `aria-live="off"` (an endlessly cycling live region is noisy) and keep the first phrase meaningful on its own. |
| 10 | SmoothUI ai-conversation | Scroll container for a message thread: follows the bottom only if within 48px, shows a "jump to latest" pill. Props `contentKey`, `className`; children are `AIMessage`. | `npx smoothui-cli add ai-conversation` | `motion`, `lucide-react`; registry dep `smooth-button` (the pill). | ADAPT: the pill uses SmoothButton (cva + v4-ish classes `outline-solid`, `shadow-xs`). Replace with our `components/ui/button.jsx`. `bg-background/90`, `overscroll-contain` are fine in v3. | MIT | `useReducedMotion` (instant scroll, no spring). | Fits `components/site/ChatWidget.js` directly: that widget keeps `messages` in state, calls `POST /api/chat` with `{messages}` and reads one JSON `{reply}` (non-streaming), and already has `role="log" aria-live="polite"`. Replace the hand-rolled scroll-to-bottom effect (`useEffect` on `[messages, loading]`) with `<AIConversation contentKey={messages.length + (loading?1:0)}>`. Keep the existing `role="log"` wrapper so announcements stay. Needs a bounded height (the panel has one). |
| 11 | SmoothUI fluid-hover-highlight | A highlight pill that follows hover/focus between sibling items (spring). | `npx smoothui-cli add fluid-hover-highlight` | `motion`; registry dep `lib` (springs.ts, `use-fluid-hover.ts` 14 KB, `use-hover-capable.ts`). | OK on v3/R18 (`bg-foreground/5`). Copy the 3 lib files. | MIT | `useReducedMotion`; hover-capable hook disables it on touch. | Use on the nav links or on the contact link list. Our `foreground` token exists. Check the highlight colour against DESIGN.md tokens. |
| 12 | SmoothUI social-hover-card | Avatar/handle trigger that expands to a card (avatar, bio, stats, follow button). | `npx smoothui-cli add social-hover-card` | `motion`, `lucide-react`; registry deps `smooth-button`, `tokens`. | ADAPT: same SmoothButton and tokens dependency. Classes `size-4/12` work in Tailwind >= 3.4 (OK). | MIT | `useReducedMotion`, `role`, `aria-*` present. UNVERIFIED how it behaves on keyboard focus vs hover only: check before shipping (hover cards are a known keyboard gap). | For contact links, show the card on hover AND focus. Placeholders only for now (no invented follower counts: CLAUDE.md "Content honesty"). Remove the stats and "follow" button, keep handle, one line and an "Open" link. |
| 13 | Vengeance UI wave-grid-background | Three.js grid of 40x40 instanced cubes that ripple with the cursor; vignette and RGB-shift post pass. | `npx shadcn@latest add https://raw.githubusercontent.com/Ashutoshx7/VengeanceUI/main/public/r/wave-grid-background.json` | `three` (already ^0.180; registry wants `@types/three@^0.186` dev), `three/addons` EffectComposer, shaders. | OK on v3/R18 (imports `three/addons/...`; works with three 0.180). | MIT | UNVERIFIED reduced-motion (read the first 6 KB only; no `matchMedia` seen). WebGL, always running; heavy on mobile. | Optional. We already ship a fixed GradientASCII backdrop (`components/GradientASCII.jsx`), so this would compete with it. Only if it replaces it, and then gate by `prefers-reduced-motion`, `IntersectionObserver` pause, and low-power fallback. Default: skip. |
| 14 | SmoothUI file-tree | Keyboard-navigable tree (`aria-expanded`, roving focus), animated expand. Props `items`, `defaultExpanded`, `expanded`, `onSelectedChange`. | `npx smoothui-cli add file-tree` | `motion`, `lucide-react`; registry dep `tokens`. | ADAPT: uses `text-brand`, `bg-foreground/[0.07]`, arbitrary shadows. Map `brand` to our `signal` token in `tailwind.config.js`/replace `text-brand` with `text-signal`. | MIT | `useReducedMotion`, tree roles and keyboard handling present. | For the project-card hover: it is a focusable interactive widget, which does not suit a hover-only popover. Render it read-only as a static, non-interactive `<ul>` look (or `defaultExpanded` all folders, `aria-hidden`), revealed on `:hover` and `:focus-within` of the card, with the same info available as text in the card for screen readers. Data: a hand-written `repoTree` per project in `kb/` / `content/`, never guessed (honesty rule). |
| 15 | Uiverse Cobp/mighty-pig-13 | Animated manila folder card: three paper layers tilt open on `group-hover` (rotateX), amber palette. | Copy-paste (Tailwind variant of the card). Page returned 403 to the fetch tool, the HTML was retrieved with a plain request. | none | OK on v3: classes are `bg-gradient-to-t`, `group-hover:[transform:rotateX(-20deg)]`, `after:` / `before:` content, arbitrary values. The class `ease` is not a Tailwind utility (no-op). | Uiverse states MIT for community elements. UNVERIFIED (the license page was blocked by Cloudflare). | No reduced-motion handling; hover only, so no keyboard or touch trigger. | Base only. Recolour amber to site tokens (`bg-signal`, `bg-paper-2`...), replace `shadow-[...]` (our config removes the shadow scale and only allows `shadow-card`), add `group-focus-within:` twins and `motion-reduce:transition-none`. Replace paper layers with the file-tree reveal (14). Our rule: no invented numbers in the card. |
| 16a | Lenis | Smooth-scroll inertia. | `npm i lenis` (1.3.30), `import "lenis/dist/lenis.css"`, `import { ReactLenis, useLenis } from "lenis/react"` | none; peer react >=17 (OK on R18). | n/a to Tailwind. | MIT | `respectReducedMotion: true` by default (smoothing off, instant programmatic scroll). | Mount `<ReactLenis root />` in a client `Providers` (we already have `components/site/Providers.js`). Anchor jumps (PillNav): use `lenis.scrollTo(target)`; native `#hash` is handled by `anchors: true`. Interplay with the ScrollStack (`components/ScrollStack.jsx`) and motion `useScroll` needs a test: both read scrollY. |
| 16b | GSAP + ScrollTrigger | Scroll-linked animation/pinning. | `npm i gsap @gsap/react` (gsap 3.15.1, @gsap/react 2.1.2). `import { ScrollTrigger } from "gsap/ScrollTrigger"`; `gsap.registerPlugin(useGSAP, ScrollTrigger)`. | none; `@gsap/react` peer react >=17. | OK on R18. | "Standard No Charge" licence, now covering all plugins (gsap.com: "GSAP is now free for everyone, thanks to Webflow's support"; npm package license field says Standard 'no charge'). Free for commercial and non-commercial use as long as end users are not charged to access the product. One prohibited use: tools that let users build visual animations without code and compete with Webflow. A personal portfolio is permitted. Text read at https://gsap.com/standard-license/ . | Use `gsap.matchMedia()` with `(prefers-reduced-motion: no-preference)` to gate animations. | We already have `motion` 12 (`useScroll`) doing the experience rail. Adding GSAP only pays off for pinned or scrubbed sequences. Avoid two animation engines driving the same element. |

### Lenis + GSAP ScrollTrigger in the Next app router (verified from Lenis README)

1. Client-only: put everything in a `"use client"` provider mounted in `app/layout.js` (server components cannot touch `window`).
2. Register once: `gsap.registerPlugin(ScrollTrigger)` inside the provider's effect, or a module guarded by `typeof window !== "undefined"`.
3. Wire (README): `lenis.on('scroll', ScrollTrigger.update)`; `gsap.ticker.add((t) => lenis.raf(t * 1000))`; `gsap.ticker.lagSmoothing(0)`. Use `new Lenis({ autoRaf: false })` in that case, or with React `<ReactLenis root options={{ autoRaf: false }} ref={lenisRef} />` and call `lenisRef.current?.lenis?.raf(time * 1000)` from the ticker (README example), and remove it on cleanup (`gsap.ticker.remove`).
4. Use `useGSAP()` from `@gsap/react` for scoped animations (auto-cleanup of triggers on unmount, important with route changes and React strict mode double-effects).
5. Reduced motion: Lenis honors it; gate GSAP with `gsap.matchMedia`.
6. Not verified here: pinning inside our `ScrollStack` (`position: sticky` stacks) together with ScrollTrigger pin spacers. UNVERIFIED, prototype first.

## 2. Tailwind v4 / React 19 dependency summary

Needs React 19: none of the 16 items. All run on React 18 (motion 12 and lenis both support React 18).

Needs Tailwind v4 (or a manual port):
- SmoothUI `tokens` registry item is pure Tailwind v4 CSS: `@utility`, `@variant dark`, `@apply` inside `@utility`, a `theme` block that becomes `@theme`, oklch values. It would not parse under Tailwind 3. Anything that lists `tokens` in `registryDependencies`: favicon-search (8), social-hover-card (12), file-tree (14), plus smooth-button.
- SmoothUI `smooth-button` (needed by animated-list 6, ai-conversation 10, social-hover-card 12) uses v4-only class forms (`outline-solid`, `shadow-xs`, v4 outline offset) and registry dep `@base-ui/react` is listed. Do not install it. Replace its uses with `components/ui/button.jsx`.

So: items 6, 10 become OK on v3 by deleting the SmoothButton import. Items 8, 12, 14 need an edit to replace token classes. Items 7, 9, 11, 1, 2, 3, 4, 5, 13, 15, 16 need no Tailwind v4.

Conclusion for the component list: nothing forces Tailwind v4 and nothing forces React 19. The SmoothUI "design system" (tokens) assumes v4, which is a reason NOT to run `smoothui-cli add` blindly. Use `npx shadcn add <url>` with `--dry-run`/`--view` or fetch the JSON and copy the single `index.tsx`.

## 3. Stack decision

Recommendation: upgrade Next and React; keep Tailwind v3 for v3 of the site.

Target versions (all verified on npm 2026-12-09):
- `next` 16.5.1 (latest; engines node >=20.9; we run Node 22/24: OK)
- `react` and `react-dom` ^19.3.1 (Next 16.5.1 peer: `^18.2.0 || ^19`; 19.x is what Next 16 ships tested)
- `tailwindcss` stay ^3.4.19 (do NOT move to 4.3.5 in this redesign)
- `motion` ^12.43 stays (current npm latest is 15.0.2, peers react ^18 || ^19; bump is optional and separate, UNVERIFIED API changes 12 to 15)
- `lenis` 1.3.30, `gsap` 3.15.1, `@gsap/react` 2.1.2 only if adopted.

Evidence:

(a) Components: none require Next 15/16, React 19 or Tailwind v4 (section 2).

(b) Security: `npm audit --omit=dev` in the repo (run today) reports `next <=16.3.0-preview.10` as CRITICAL, 28 advisories, including: unauthenticated RCE in the Image Optimization API (GHSA-2xp9-vwfh-vxw4 AVIF, GHSA-2464-fhr4-w9xw SVG), RCE on Windows-hosted servers (GHSA-p293-qw3h-jr36), several App Router / Server Components / Server Actions DoS (GHSA-mwv6-3258-q52c, GHSA-8h8q-6873-q5fj, GHSA-q4gf-8mx6-v5v3, GHSA-m99w-x7hq-7vfj, GHSA-p3m5-59mp-jv5r), SSRF (rewrites, WebSocket upgrades, Server Actions), cache poisoning, request smuggling, middleware bypass, XSS in CSP nonce handling. Plus `postcss <=8.5.22` (high, bundled in `next/node_modules`), `nanoid <=3.3.17`, `source-map-js` (high). Via the GitHub advisory API (`affects=next@14.2.33`) 28 advisories apply. For most of them there is NO patched 14.x release: the last 14.x is 14.2.35 (it only fixes the 2 early DoS ones) and the newer advisories list first-patched versions only in 15.5.x and 16.x. Staying on 14 is not a viable security position. The practical exposure for this site is smaller (no Server Actions, no rewrites, no custom server, `next/image` not used; Vercel hosting), but the audit will stay red and a CI audit gate cannot pass on 14.
  - I installed in scratch dirs (not the repo): `next@15.5.29` + react 19 leaves 2 findings (the bundled postcss, via next); `next@16.5.1` + react 19 gives `found 0 vulnerabilities`. So 16.5.1 is the only version that clears audit. 15.5.29 (dist-tag `backport`) is the fallback.

(c) Migration cost (this repo):
- Next 14 to 16: no `middleware.*`, no `next.config.*`, the only route handler is `app/api/chat/route.js` with `runtime = "nodejs"` and `dynamic = "force-dynamic"` (both still valid), no use of `cookies()`/`headers()`/`params` in `app/` (grep). Async request APIs and the `middleware` to `proxy` rename therefore do not touch us. Next 16 uses Turbopack by default for `next dev` and `next build`: verify the PostCSS/Tailwind v3 pipeline and the `three` imports build (UNVERIFIED, run `npm run build`). The `@next/font` `next/font/google` list: only 16.5.1 knows Google Sans (see section 5).
- React 18 to 19: `forwardRef` still works; check libs: `@radix-ui/react-slot` ^1.2 and `lucide-react` 1.x support 19 (UNVERIFIED peer ranges, run `npm ls` after install). Test suites in `tests/` are Node-only, offline, so they are not affected by React.
- Tailwind 3 to 4 (why not now): `tailwind.config.js` relies on `corePlugins: { container: false }` (explicitly unsupported in v4.0 JS configs per the official upgrade guide), a replaced `boxShadow` scale (`none`, `card` only) and renamed radius keys (`rounded-sm` etc. are remapped to site radii, and v4 renames `shadow-sm` to `shadow-xs`, `rounded-sm` to `rounded-xs`, `outline-none` to `outline-hidden`, `ring` to `ring-3`), a custom `token()` colour helper using `<alpha-value>` with `color-mix` (v4 compat for `<alpha-value>` is UNVERIFIED), the `tailwindcss-animate` plugin (replaced by `tw-animate-css` 1.4.0 in v4), `@tailwind` directives in a 340-line `globals.css` with Hallmark comment gates, and a locked, measured visual system (DESIGN.md contrast numbers). v4 also changes default border colour, button cursor, ring width and requires Safari 16.4+/Chrome 111+/Firefox 128+. `npx @tailwindcss/upgrade` can load the old file with `@config "../tailwind.config.js"`, but corePlugins would be dropped and every shadow/radius utility would need a visual diff. Estimated cost: 1 to 2 days plus screenshots of both colourways, for a benefit none of the 16 components need. Revisit after v3 ships.
- Order: (1) branch, bump next/react/react-dom, `npm run build`, `npm test`, `npm audit --omit=dev`; (2) only then add components.

## 4. Data feeds (GitHub user `DhanushAnegondi`)

### 4a. Contribution calendar, no token

Tested live today:
- `https://github.com/users/DhanushAnegondi/contributions` returns HTTP 200 text/html, 225 KB, no auth. 369 `<td>` day cells with `data-date="YYYY-MM-DD"` and `data-level="0..4"`; per-day counts are only in `<tool-tip>` text ("No contributions on December 7th." / "N contributions on ..."), so counts need a regex on the tooltip text; also contains the line "N contributions in the last year". It is an undocumented scrape target: markup can change without notice. Treat as a best-effort source.
- Public JSON proxy `https://github-contributions-api.jogruber.de/v4/DhanushAnegondi?y=last` returns 200 JSON: `{ total: { lastYear: 1138 }, contributions: [{ date, count, level }] }`, 369 entries. It scrapes the same HTML, adds a third-party dependency and availability risk (and sends the username to a third party; the username is public). Use as secondary fallback only.
- GraphQL `user(login).contributionsCollection.contributionCalendar` (`totalContributions`, `weeks[].contributionDays[]{date, contributionCount, color}`) needs a bearer token (any valid token, even with no scopes, for public data). With a token with `read:user` and the user's "include private contributions" setting on, private counts are included as anonymised counts. UNVERIFIED here (no token in this session).
- Recommended order: GraphQL if `GITHUB_TOKEN` is set, else HTML scrape, else the proxy, else a static "n contributions" fallback or hide the block. Normalise all three to `{ total, days: [{date, count, level}] }` in one server module (`lib/github.js`), with unit tests against saved fixtures (offline tests per repo rule; false-positive evidence from strings the builder did not write).
- Component: build a 53x7 grid yourself. Spell `chart` (item 3) is a line chart and is the wrong visualisation for a calendar.

### 4b. Repos active in the past 7 days

Tested `https://api.github.com/users/DhanushAnegondi/events/public`: HTTP 200, `Cache-Control: public, max-age=300`, ETag supported, `X-Poll-Interval: 60`, unauthenticated limit 60 requests/hour per IP (`X-RateLimit-Limit: 60`, `rate_limit` endpoint shows core limit 60). It returned 30 events (page 1, covering about 24 hours: 25 PushEvent, 4 CreateEvent, 1 DeleteEvent). Fields: `id, type, actor, repo{name,url}, payload, public, created_at`. Only public events and public repos appear (private repo activity is excluded, so it cannot leak private repo names). Limits: events API keeps at most 300 events / 90 days, 30 per page, and can lag by minutes. Busy days push older days out of page 1, so a 7-day window needs `?page=2..` and may still miss days.

Better source for this feed: `GET https://api.github.com/users/DhanushAnegondi/repos?sort=pushed&per_page=30` (tested, 200). Each repo has `name, description, language, pushed_at, private:false, fork, html_url`. Filter `pushed_at >= now - 7d` and `!fork`. One request, includes the description, exact last-push time and language. Today it returned: lakehouse-from-scratch (pushed 2026-12-09), Unishare_asc, blogsite, portfolio_Dhanush, System-Design-DE. Use events only if you want "N pushes" per repo (count `PushEvent`s grouped by `repo.name`, `payload.size` for commit counts).

Recommendation: server-side `fetch(url, { next: { revalidate: 900 }, headers: { Accept: "application/vnd.github+json", ...(token && { Authorization: "Bearer " + token }) } })` in a server component or route handler (with `GITHUB_TOKEN` optional, server-only, never `NEXT_PUBLIC_`; fine-grained token with no extra permissions raises the limit to 5,000/h). Cache 15 min so the 60/h limit is not an issue (Vercel shares IPs, so unauthenticated limits can be hit by other tenants: use the token in production). On any error, non-200, `X-RateLimit-Remaining: 0` or an empty result, render the last good result from the data cache or a static "Recent work" list from `kb/`, never an error and never an empty "active" claim. Mark the block "Public repositories pushed in the last 7 days" and show the fetch time. Wrap in `Suspense` with `ContentSkeleton` (item 7). Honesty: the feed shows repo names, descriptions and dates only, no counts or claims that are not in the API response. Names on the banned list (`lib/chat/banned.js`) must be filtered out of the feed output before render (public repos could carry such a name; check each `name` and `description` against the banned list).

### 4c. "Song changes every 5 minutes"

| Option | How | Needs | Failure modes | Honest label |
|---|---|---|---|---|
| Curated rotating list | `idx = Math.floor(Date.now() / 300000) % tracks.length`; tracks in a local file (title, artist, cover image, Spotify URL). Compute on the client after mount (avoid a hydration mismatch) and re-tick on a 5 min timer, or on the server with `revalidate: 300`. | nothing | none; deterministic, testable with a fake clock | "On rotation", "From my playlist" |
| Spotify now-playing | `GET /v1/me/player/currently-playing`; OAuth authorization-code flow once, store a refresh token in env, exchange for an access token per request. | Spotify app, client id/secret, refresh token, `user-read-currently-playing` scope; server-side route with caching | 204 when nothing is playing, token expiry, rate limits, Spotify developer-mode quotas and policy changes (UNVERIFIED for 2026), secrets to manage | "Listening now" only while `is_playing` is true and fresher than a minute; otherwise "Last played" |

Recommendation: the curated rotating list. It meets "changes every 5 minutes", needs no secrets, and cannot show a stale or empty state. Do not label it "Listening now", because it is not live: use "On rotation" with the time bucket hidden. Use the Spotify embed or the Spell card's visual only; skip `spotify-url-info` (item 4) unless you want cover art auto-fetched, in which case run it once at build time (script writing the metadata into the repo) and never at request time. All track info must be real and typed by the owner (no placeholder songs in production).

## 5. Fonts: Google Sans on the web

Verified three ways (Google Fonts CSS API, Google Fonts metadata JSON, `google/fonts` repo, all today):
- Google Sans is on Google Fonts under the SIL OFL, free to self-host and embed. Families (exact names):
  - `Google Sans Flex`: variable, sans-serif, axes `wght 1..1000`, `wdth 25..151`, `opsz 1..144`, `ROND 0..100`, `slnt -10..0`. Added 2024-11-21 (METADATA.pb), last modified 2026-12-02. Latin, latin-ext, math, symbols, vietnamese, cherokee etc.; no cyrillic/greek in Flex.
  - `Google Sans`: variable, axes `wght 400..700`, `opsz 17..18`, `GRAD -50..200`; regular and italic; many scripts including cyrillic and greek. Last modified 2026-12-08.
  - `Google Sans Code`: monospace, axes `wght 300..800`, `MONO 0..1`; regular and italic; latin, latin-ext, math, symbols.
  - Note: `Product Sans` is a different, restricted family (license `googlerestricted`); do not use it.
- CSS URLs respond 200: `https://fonts.googleapis.com/css2?family=Google+Sans+Flex`, `...family=Google+Sans`, `...family=Google+Sans+Code`.
- `next/font/google` support depends on the Next version: its bundled `font-data.json` has NO Google Sans entries in 14.2.33 (installed) or 15.5.29 (checked). Next 16.5.1 contains all three (`Google Sans`, `Google Sans Code`, `Google Sans Flex`). So the stack bump in section 3 is required for `next/font/google`.
- Alternative that works on any Next version: Fontsource, OFL, same files, self-hosted from npm like the repo already does: `@fontsource-variable/google-sans-flex` 5.3.5, `@fontsource-variable/google-sans-code` 5.3.3, `@fontsource-variable/google-sans` 5.3.4. Import as `import "@fontsource-variable/google-sans-flex";` and set `font-family: "Google Sans Flex Variable"` (Fontsource variable packages append " Variable"; name UNVERIFIED for these specific packages, check the package README).

Exact `next/font` usage (Next 16.5.1, JS):

```js
// app/layout.js
import { Google_Sans_Flex, Google_Sans_Code } from "next/font/google";

const sans = Google_Sans_Flex({
  subsets: ["latin"],
  variable: "--font-body",      // matches tailwind fontFamily.sans -> var(--font-body)
  display: "swap",
  // variable font: omit `weight` to get the full wght range
  // optional axes: axes: ["wdth", "opsz", "ROND"]  (only axes other than wght need listing)
});
const mono = Google_Sans_Code({
  subsets: ["latin"],
  variable: "--font-outlier",   // matches tailwind fontFamily.mono -> var(--font-outlier)
  display: "swap",
});

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`} data-theme="dark" suppressHydrationWarning>
      ...
```

Notes: import names use underscores (`Google_Sans_Flex`, `Google_Sans_Code`, `Google_Sans`). Flex has no cyrillic/greek subsets, so only `latin`/`latin-ext` can be requested. Our current stacks in `globals.css` use `--font-body` and `--font-outlier` and the current faces are Host Grotesk and Atkinson Hyperlegible Mono via Fontsource imports (not next/font), so the CSS variables are set in `:root` today; the migration is: remove the two `@fontsource-variable` imports and their `font-family` stack names, then let next/font set the variables. Exact axis syntax for next/font on `Google_Sans_Flex` is UNVERIFIED (check the generated type in `node_modules/next/dist/compiled/@next/font/dist/google/index.d.ts` after the upgrade).

## 6. Blocked / UNVERIFIED list

- Vengeance logo-slider: the marquee CSS is not in the registry JSON; page source view was "Loading source code…". Reduced motion UNVERIFIED.
- Uiverse licence page blocked by Cloudflare (403 on the license URL; the card HTML itself was retrieved). MIT status UNVERIFIED.
- wave-grid-background: only the first 6 KB of source read; reduced-motion handling UNVERIFIED.
- social-hover-card keyboard behaviour UNVERIFIED (13.5 KB source not read in full).
- GraphQL contribution calendar: not tested (no token available).
- Spotify API 2026 developer policies: UNVERIFIED.
- Tailwind v4 compat of `<alpha-value>` in legacy configs: UNVERIFIED.
- Next 16 + Turbopack with this repo's PostCSS/Tailwind v3 and `three`: not run (research only, no repo change).
- `smoothui.dev/docs/installation` returned 404, so SmoothUI's stated Tailwind/React requirement is inferred from the registry `tokens` JSON (v4 syntax), not from a docs statement.

## Sources

- https://www.vengenceui.com/components/logo-slider ; https://raw.githubusercontent.com/Ashutoshx7/VengeanceUI/main/public/r/logo-slider.json ; .../wave-grid-background.json
- https://spell.sh/docs/logos-carousel ; /docs/chart ; /docs/spotify-card ; /docs/blur-reveal ; registry `https://spell.sh/r/<name>.json`; https://github.com/xxtomm/spell-ui
- https://smoothui.dev/docs/components/{animated-list,content-skeleton,favicon-search,fade-through,ai-conversation,fluid-hover-highlight,social-hover-card,file-tree} ; registry `https://smoothui.dev/r/<name>.json` (also `tokens`, `lib`, `smooth-button`); https://github.com/educlopez/smoothui
- https://uiverse.io/Cobp/mighty-pig-13
- https://lenis.dev/ ; https://github.com/darkroomengineering/lenis (README, packages/react/README.md)
- https://gsap.com/ ; https://gsap.com/standard-license/
- https://tailwindcss.com/docs/upgrade-guide
- https://api.github.com/advisories (affects=next@14.2.33) ; `npm audit --omit=dev` in the repo and in scratch installs of next 15.5.29 / 16.5.1
- https://github.com/users/DhanushAnegondi/contributions ; https://github-contributions-api.jogruber.de/v4/DhanushAnegondi?y=last ; https://api.github.com/users/DhanushAnegondi/events/public ; https://api.github.com/users/DhanushAnegondi/repos
- https://fonts.googleapis.com/css2?family=Google+Sans+Flex ; https://fonts.google.com/metadata/fonts ; https://github.com/google/fonts/tree/main/ofl/googlesansflex ; https://unpkg.com/next@16.5.1/dist/compiled/@next/font/dist/google/font-data.json ; npm `@fontsource-variable/google-sans-*`
