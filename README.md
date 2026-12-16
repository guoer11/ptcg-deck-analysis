# PTCG 日本牌組分析 v0.0.1

初始唯讀來源測試；最近七天 City League / CL，若無賽事則驗證 1115633。完整分頁、60 張驗證、限制請求速率及筆數。僅輸出統計，不公開玩家資料或金鑰。不下載圖片。尚未接上自動資料庫寫入或排程。遇到來源拒絕或錯誤停止，不繞過限制。


## v0.1.0 private dashboard
- Sample preview uses the existing expiring test token; permanent admin requires Supabase Auth user with server-controlled app_metadata.jp_analysis_admin = true.
- Selected-event import is capped at 64 rankings, explicit permission confirmation, no automatic schedule. Source listing and results are read in browser; deck completion in Edge Function. No player IDs or names stored.
- Existing event/deck data kept. Official thumbnails are opt-in and linked directly; statistics are among complete published ranked decks only.


## v0.2.0 card-name localization
`card-names-zh.js` contains an initial manually matched dictionary with official Taiwan source URLs. Exact Japanese names remain canonical. Unmatched names display original Japanese with a pending marker; no guessed translations. The language selector and search apply to deck details and statistics. This is not a full or automatically refreshed card catalog.


## v0.3.0 visual deck details and admin setup
Deck thumbnails default on, full deck preview and lazy-loaded official individual card images with counts, expandable text list retained. No image files are mirrored. One-use admin setup lets the operator choose email/password; backend assigns server-controlled admin metadata. Existing sample token is separate and expiring.


## v0.4.0 official regional card catalogs
Private admin manual import, Japan standard search and Taiwan standard or expansion code pages. Bounded pages, saved cards skipped, completed-page checkpoints; no background job. Matching is an invoker view requiring exact series and collector number, artist and HP agreement, unique candidate; exact matched Taiwan images in zh mode. Unmatched use existing names or original Japanese. Initial verified MC Beldum pair only. Full catalog import, remaining parser variants and other set aliases require validation and permission.


## v1.0.0 navigation and authentication transition
Responsive sidebar, separate Japan events, Taiwan links, current-event analytics, event update, catalog and account pages. Google PKCE frontend prepared, existing admin email login retained until provider configuration and account linking verified. No change to Taiwan repository, database access rules or data. Google callback: https://gizxguchmaatxaopfnxo.supabase.co/auth/v1/callback; app redirect https://guoer11.github.io/ptcg-deck-analysis/.

## v1.4.0 optional secondary archetype artwork
Main card and optional overlapping secondary card, selected from existing official JP/TW card catalogs. Secondary art is stored on research_deck_type and saved with the rule via research_rule_save_v140; existing rules and single-card art are retained. The existing classification algorithm and Taiwan site are unchanged.

## v1.5.0 City League Tier
Official stored CSP and ranked-deck share modes, Japan calendar rolling 7/14/30 days or whole selected environment, division filter, fixed automatic Tier 1–4 thresholds (15/8/3/1%; below 1% grouped under Other, retaining individual deck cards; no local overrides), group art, paged deck detail. Only complete ranked City League deck lists are counted; CL excluded; unknown/mixed included in denominators but ungraded. No estimated CSP from capacity. Missing data shown explicitly.

## v1.6.0 date and environment event updates
Default last 7 Japan-calendar days (inclusive), custom dates or selected JP environment interval ending the day before the next environment, capped at today. City/CL filters use existing official event type parameters. Prefer official start_date/end_date (YYYY/MM/DD) parameters; validate returned dates and locally archived complete events in range, fall back to full published-result scan if date filtering fails validation or is rejected with 400/422. No early stop based on unverified sorting; deduplicate IDs, detect incomplete/repeated pages, preserve partial candidates for single-event import only, require completed scan for batch import. Existing authorization, per-event validation, pause and skip-complete logic retained.

### Event scan pagination refinement
The official list returns 20 rows per full page; if no total is supplied, a short page terminates the scan. If an explicit total indicates more results, continue and report failures as incomplete. Previously obtained candidates can be batch-imported after an explicit incomplete-scan confirmation; existing complete events are skipped. A mid-scan HTTP 404 is not automatically treated as a successful full scan.

## v1.7.0 Tier custom date range
Default whole environment, optional inclusive Japan-calendar start/end dates, intersected with existing environment and division filters; same filter snapshot for ranking and paginated deck detail. Existing rolling periods and v150 RPC remain compatible. Date changes invalidate stale results until applied.

## v1.8.0 Deck construction analysis
Admin single-event usage and cross-event stats consolidated into archetype/variant analysis with independent environment, date, division and City/CL filters. Limitless-style average copies (all decks including zero), grouped card art and usage details. Same name/category merging or print-specific mode, representative official art, and Tier detail shortcut. Sample role retains original single-event view. Existing classifications and raw records untouched.

## v1.9.0 Tier PNG export
Export current Tier 1–4 as a variable-height 1600 px wide PNG (scaled down only for browser canvas limits), with environment, actual recorded event dates only (not requested filter dates), division, mode, counts, main/secondary artwork and percentages. Excludes Other/mixed without changing denominators and omits empty Tier rows while retaining original tier numbers. Preview/download; authenticated allowlisted public official image relay only when browser fetch fails; missing art reported. No schema changes.

## v1.9.1 Environment analysis tabs
Sticky Tier / Deck construction tabs below the main header. Only the active panel loads on entry; switching between previously visited tabs keeps filters, results and detail state. Returning from another main page refreshes the active tab and lazily refreshes the other when selected, so updated rules/events can be reflected. Global reload refreshes the active analysis. Last tab preference is stored locally, sample role remains single-event-only. Tier detail shortcut switches tabs and passes its filters. No backend changes.

## v1.9.2 Sidebar icon refresh
Custom inline blue SVG icons based on the approved navigation icon design, optimized for 28 px display. Includes account icon for consistency. Navigation targets, role visibility and mobile drawer behavior unchanged; no external icon assets or backend changes.

## v1.9.3 Analysis tab icons
Replace the Tier trophy emoji and construction text glyph with custom inline illustrated SVG icons matching sidebar style. Keep existing tab controls, access and switching behavior. No backend changes.

## v1.10.0 Card usage deck drill-down
Click the usage count in the average construction grid or usage details table to list matching ranked decks with per-deck copies, event date, location, rank and existing full deck modal/copy action. Same successful analysis filter snapshot and exact name/category/print semantics; rolling dates frozen at analysis time. Sort by copies/date/rank, 24 entries per page, detect differences from the original sample counts. Admin-only edge action and service-role-only invoker RPC; original card-image click preserved.

## v1.11.0 Automatic environment sync
After each successfully completed regional card update, discover new expansion codes from official product links and the newly refreshed card series. Read official product detail title and explicit full release date; reject ambiguous dates and non-expansion products. Auto-insert new official products and future environment boundaries, never overwrite existing environment dates or add older historical boundaries. Same-day newly discovered packs are grouped when possible. Japan and Taiwan dates independent; manual selected-market sync allows retry without card re-download. A source failure is reported separately from completed card updates. Candidate discovery is bounded; nonstandard official page paths and missing dates require manual review. Admin-only action and service-role-only invoker write RPC.

### v1.11.0 follow-up: early Taiwan product names and catalog cache refresh
Japanese-only card updates also check Taiwan's official expansion metadata without downloading TW cards. Official TW names can be stored before dates are confirmed; no environment boundary until a verified date exists. Japanese environment labels prefer existing TW environment labels, then matching official TW product names (all components must match for combined sets). Catalog updates, repairs and manual translation changes invalidate deck, rule, browser and analysis caches without changing original cards, classifications, or draft rule conditions. Existing environment dates remain unchanged.

## v1.11.1 Tier export card art layout
Draw the main card first and a smaller secondary card in front at the lower-right corner (about 65% of main height), matching the on-screen card stack. Single-card and missing-image fallback behavior, ranking values and export dimensions unchanged. No backend changes.

## v2.0.0 Personal image-first deck editor
Import archived Japanese 60-card lists into private editable drafts; individual art tiles, quantity controls, search and explicit replacement. Convert via existing validated print mapping and equivalent basic Energy names, unresolved JP cards remain visible with suggested search names. Personal decks are owner-only via RLS and admin claim; optimistic timestamp updates, no source deck writes. Copy card list / Taiwan IDs and export PNG. Official Taiwan code issuing and automatic official builder import are not verified and are not implemented; link to official builder, final format/legality must be checked there. No new external libraries.

## v2.1.0 Card gameplay and effect-equivalent conversion
New imports capture official gameplay text, energy glyphs, available evolution stage, HP, weaknesses/resistance/retreat, rule/rarity labels when exposed by the official HTML; original metadata is retained. Unknown glyphs or incomplete boundaries remain unverified; no incomplete effect fingerprint. Existing cards can be backfilled by market or individually in card detail, with progress, pause/resume by persisted completion, optional retry of partial records. Catalog standard-list sweeps record recent membership. Effect equivalence uses an exact same-language fingerprint including name, HP and gameplay text plus the existing verified JP/TW print bridge, with same-language TW alternatives where available; only recently listed TW standard versions are selected by the new effect-based path. The old exact-print and basic Energy fallback remains and does not certify legality. Normal/original/newest/rare preferences and suggested equivalent versions in the editor, official text shown in card detail with energy badges; final deck legality remains official-site verification. Official raw HTML parsing tested with fixtures, full live backfill not yet verified. No official deck-code generation.

### v2.1.0 follow-up: card detail layout
Move print metadata beneath the left artwork, present HP/type and grouped attack name/cost/damage on the right, remove verified duplicated defense tables from displayed text while preserving original source/effect fingerprints. Unrecognized fragments remain visible. Responsive single-column layout on small screens. No database changes.

## v2.1.1 Persistent admin sign-in
Persist the existing Supabase access/refresh session in project-specific localStorage, migrate legacy sessionStorage when available; sessionStorage fallback if persistent storage is unavailable. Restore on startup and retry on foreground/network recovery. Serialize token refresh via Web Locks where available, adopt rotated same-session credentials across tabs, and clear both stores on explicit logout. Server authorization unchanged. Browser/PWA storage deletion or revoked/expired auth still requires sign-in. No password storage or backend changes.

### v2.1.1 follow-up: mobile cached entry recovery
Versioned index.html launch URL, manual fresh-load control on sign-in page, network-only VERSION checks at startup/foreground, guarded against OAuth callbacks, active updates and unsaved deck drafts. OAuth redirect remains registered root; callback cleans the URL back to the versioned entry. Existing cached pre-fix HTML cannot run new code until a fresh entry is opened. No global browser storage clearing, database changes, or new version number.

## v2.1.2 Clear event search error messages
Explain first-page official 404 as possibly no published results, not confirmed empty; suggest broader dates/retry. If local completed events exist or an unfiltered request fails, show unavailable official list. Later-page 404 preserves candidates and explains partial results. Keep original status in diagnostic log; no changes to import, retry or database behavior.

## v2.1.3 Deck conversion timeout fix
Filter eligible Taiwan standard-list records first, skip effect matching when there are none, and materialize print mappings once per effect query. Optional smart lookup failures no longer discard exact-print, name hints or basic Energy mappings; show a clear warning in the editor. Existing validation and authorization unchanged. Real 60-card source cxcY8x-t6pvvE-x8xa8G tested within the existing 8s database limit; 34 cards match existing exact/basic fallback conditions; no current TW standard-list timestamps, so smart candidates remain unavailable until an actual standard catalog sweep. A rollback-only nonempty-candidate test passed. No user draft writes or fabricated standard confirmations.

## v2.1.4 Taiwan gameplay print-boundary fix
For Taiwan non-Pokemon cards, identify the official expansion mark image followed exclusively by recognized print metadata; exclude that suffix from gameplay text and the effect fingerprint. Preserve the observed regulation mark/rarity separately. Basic Energy with an exact recognized name and official basic-energy heading is recognized by type alone. Unknown gameplay icons and ambiguous boundaries remain unverified. Existing verified records and historical decks are untouched; use the existing Taiwan detail backfill with retry of partial records to re-read affected official pages. No database schema or authorization changes. Tests use representative HTML fixtures matching observed official metadata; live full backfill not yet verified.

### v2.1.4 follow-up: Japanese legacy evolution glyphs and HP-bearing Items
Recognize the three exact official legacy evolution glyph paths, preserving their semantic labels; mismatched alt text or unknown images remain unverified. For Japanese cards, prefer an explicit first gameplay trainer/energy heading within the gameplay container over the presence of HP, retaining the HP and any ability/effects in the fingerprint. Existing Pokemon validation and Taiwan parsing are unchanged. Retry only incomplete cards. Tests reconstruct the 11 stored partial records using the official glyph URLs and gameplay structure; production re-fetch still needs verification.

### v2.1.4 follow-up: Taiwan deck and promo expansion marks
Accept literal or percent-encoded spaces in the official mark filename and the exact PROMO.MARK filename; accept promotional collector numbers such as 016/M-P and 092/SV-P. Continue to require a print-only suffix and recognized official mark path; unknown gameplay icons and trailing effect text remain unverified. Test fixtures reconstructed from actual partial records; not a live full backfill. No schema, authorization, or existing completed record changes.

### v2.1.4 follow-up: legacy Taiwan print marks and metadata
Validate the decoded filename in the official expansion-mark directory, accepting Unicode names and @4x variants; continue requiring a print-only suffix. Support unnumbered promotional series marks and comma-separated collector numbers. Recognize official basic-energy name variants 基礎 and 炎 as basic-energy types. Unknown effect images, foreign paths, encoded traversal, and additional trailing effect text stay unverified. Fixtures reconstructed from current incomplete database records and representative official mark URLs, not a live full backfill. No database schema or completed-record writes.

## v2.2.0 Taiwan official standard deck registration
Read the current standard-selected official deck-builder complete cardList before every conversion and issuance. Exact/effect/basic Energy and previously converted Taiwan IDs are constrained to that snapshot; draft cards not verified are not submitted. Missing Japanese source prints can be fetched from the official Japanese detail page without labeling them standard. Explicit, hash-pinned equivalent Crushing Hammer wording bridge. Admin-only Edge Function submits the official check, beforecheck and token-bearing register form using only its own anonymous official session; no third-party services or official account login. No automatic retry of registration. Verify the returned code by reading the official deck builder and comparing all card IDs and quantities. Link directly to /tw/deck-build/recipe/{code}/. Public sample Kxwtyw-offWGz-UgVuPi verified 60/60 through the official HTTP workflow; source cxcY8x-t6pvvE-x8xa8G mapped 60/60 in SQL. No existing personal drafts or historical event rows changed. Full end-to-end browser/Edge Function integration still requires testing. The initial migration includes reserved paginated snapshot staging tables; the deployed conversion uses the official builder's full-list response instead.

### v2.2.0 follow-up: restore personal deck initialization
Restore edRest, edList and edSave inadvertently omitted when replacing the conversion function. Preserve original personal deck CRUD and optimistic concurrency. Move page navigation inside the import try/finally, clear busy controls on reset, show loading status, and invalidate editor asset cache. Runtime initialization/list/new/import/save tested with mocked DOM and network, not a live personal-deck write.

## v2.3.0 Import official deck codes
Import a Japanese or Taiwan official code or allowlisted official deck URL from My Decks or the editor. Read the official public deck, validate all 60 cards, retrieve missing print metadata via the existing authenticated catalog function without labeling it standard, then run current Taiwan standard mapping. Unmapped cards remain visible in original versions and cannot be issued as an official Taiwan deck until resolved. Import creates a new unsaved draft and only replaces the open editor after successful source read and mapping; no automatic write/issuance. Store source_market alongside source_code, default JP for old drafts, preserve RLS and optimistic concurrency. Original official source can be restored, including Taiwan; archived JP restore remains supported. Public samples 5VVvdb-nj7TG1-VkkFVk and dqBYHh-YwBWck-iDxXQW both read 60 cards and mapped 60 in SQL. Live authenticated browser operation still needs verification.

## v2.4.0 Deck editor window and catalog filters
Open the editor as a native in-site modal, independent of the personal-decks list, full screen on mobile. Keep a sticky close header and toolbar. Close/Escape retains the unsaved-change confirmation and busy guard. Reuse the Card Search series data and renderer; card picker supports series/category-only browsing with optional name, resets pagination on filter changes, ignores stale search/series responses and preserves effect suggestions. No backend or data migration. Existing official import/issuance, save and restore remain intact. Browser-specific layout and nested modal behavior require real device testing.

### v2.4.0 follow-up: official card categories
The shared catalog view now prioritizes official gameplay.kind over historical tournament category and HP fallback. Fossil Items remain Items. Existing personal deck rows are corrected by market and card ID, changing category and updated_at only; historical decks and quantities are untouched. Editor conversion, archived deck import and equivalent-version selection receive official categories. Unknown categories are not inherited from an unrelated replacement card. Database audit: TW 5736 and JP 5975 categorized, zero unknown. M7 Battle Arena returned by Stadium filter. Live browser interaction not yet tested.

## v2.4.1 Relative Tier ranking
CSP mode tiers are based on the highest eligible archetype CSP in the selected filters; ranked-deck share mode uses the highest eligible archetype count. Thresholds: 75/50/25/10% of the leader; below 10% and unknown/mixed/pending groups are Other. Ineligible groups remain in the overall share denominator but cannot set the leader. No positive leader means no graded groups. Displayed percentages and ordering remain unchanged; web and PNG export share the same classification and omit threshold labels. No database changes.

## v2.5.0 In-page navigation and card preview
Same-document session-scoped history for primary pages, event details, deck-browser groups, analysis tabs, Tier detail and read-only deck/card/usage dialogs. Back/forward and floating return use the same navigation state; cached list snapshots preserve filters and scroll positions during a session. Card-image-only links open a native stacked dialog with previous/next, keyboard, touch swipe, and backdrop/close controls; external official pages and card-selection actions retain their original behavior. Editor dialogs keep their existing unsaved-work protection. No database changes.

## v2.6.0 Recent two JP environments (permanent retention)
Japan event archive keeps the two most recent effective environment dates (Tokyo calendar), with historical environment definitions retained for classification and TW unaffected. Daily Supabase pg_cron job at 18:10 UTC (02:10 Taiwan / 03:10 Japan) permanently removes older JP results, events, and deck lists referenced exclusively by removed events, including per-deck overrides for those removed deck lists. Shared decks, personal decks, card catalogs, translations and classification rules are preserved. The database rejects inserts or date updates of expired events. Event-browser and analysis environment filters show the latest two with Unassigned last; event scan limits are clamped or validated against the cutoff. First production run on 2026-12-05: cutoff 2026-09-16; zero rows deleted. No local computer or external scraping service required for retention; the existing official event collection workflow is unchanged.

## v2.7.0 Deck editor ordering and search responsiveness
Stable category order (Pokémon, items, supporters, tools, stadiums, energy, then unknown separately) is applied to actual card arrays, including import, conversion, save, reload, copy, PNG and official issue payload. Within each category, pointer drag handles support mouse/touch/pen; adjacent arrows and keyboard alternatives preserve category boundaries. Official server receives ordered input but may independently rearrange the rendered deck. Editor search adds session-scoped two-minute LRU result cache, concurrent identical-request reuse, debounced typing with IME handling, immediate cached series and preloaded series on My Decks entry. Cache is invalidated on catalog changes and logout; server authentication and official validation are unchanged. No database migration.

## v2.8.0 Official event size labels
Event cards, deck browser/Tier/usage detail cards and deck/event dialogs show official event capacity from existing jp_events metadata. Capacity is explicitly labeled as a limit. Unverified actual attendance is omitted from the display, and published ranking counts are never substituted. Missing metadata is resolved with a session-scoped cache and a shared paginated request to the existing authorized events endpoint. No database or edge deployment needed.

## v2.8.1 Default to latest environment
Japanese event browsing, Tier ranking and deck construction analysis select the newest effective JP environment on initial load. Options are newest, previous, unassigned, all; explicit selections remain while the session is active and valid. New login resets the default. No database changes.

## v2.8.2 Simplified editor card controls
Click/tap a card image to open existing card-effect details; drag the image directly to reorder within its category. Touch requires a 320ms hold, and ordinary vertical swipes remain available. Focused images support arrow-key reordering. The per-card effect, replace and drag/arrow buttons are removed; quantity and removal stay. Underlying picker and official conversion functions are retained. No database changes.

v2.8.2 follow-up: the separate remove row is replaced by a top-right × overlay. It is a sibling of the card image action, so tapping it removes the entire card entry without opening details or starting a drag. The quantity controls remain below the image.

v2.8.2 follow-up: the remove × is moved into a dedicated, normal-flow row aligned to the outer card tile's top-right edge. This reserves vertical space for the entire touch target on desktop and mobile, rather than covering the card image or its HP/type symbols. The image remains full width.

v2.8.2 follow-up: remove the dedicated top control row and per-card market/standard text. The remove × shares the right side of the existing card-name row, outside the card art; full-width art, quantity controls and the overall standard-validation counter remain. Card-name tooltip retains per-card validation status. No database changes.

v2.8.2 follow-up: same-version asset update detection compares versioned local JS/CSS links in the deployed index with the running page, without changing VERSION. The check is throttled, runs on page visibility/return and periodically, and does not automatically reload same-version changes during an open dialog or unsaved draft. Already-loaded clients using the previous version-only checker need one manual fresh-page load to obtain the new checker.

v2.8.2 follow-up: align the remove icon closer to the tile's outer right edge and use a single-line, responsive card name. Names shrink as needed to a 9px minimum; exceptionally long names use an ellipsis, retaining the full tooltip and card detail. No extra row or image overlay.

## v2.8.3 Taiwan default for rule artwork
The main/secondary artwork pickers default to Taiwan cards and still allow Japan. Required/excluded card rule pickers remain Japan-only, preserving Japanese card ID matching. No database changes.

## v2.9.0 Tier family grouping
Tier-only groups merge existing root classification keys via a unique mapping; the original classification and Japanese event browser are unchanged. Main/secondary artwork can be selected from the official catalog (Taiwan by default). Tier detail filters by original leaf; construction analysis supports merged and original leaf keys. Tier PNG uses the aggregated data. Seeded steel Lucario from the three confirmed distinct classifications. RLS and grants restrict the new tables/RPCs to service_role, behind the existing admin-verified edge. No changes to official event collection.

## v2.10.0 Environment trends
Third environment analysis tab compares two custom dates and displays consecutive seven-day bins ending on period B's end date (4/6/8 weeks). Both periods use the same environment, division and current family/leaf recognition. Metrics: complete TOP16 deck share or official CSP share, change in percentage points, relative Tier, counts, CSP, champions, runners-up and TOP8. Zero sample denominators produce unavailable percentages rather than zero; only confirmed zero occurrences within a nonempty sample count as zero. New/emerging labels refer to the two compared samples, not first-ever play. Weekly line gaps indicate no data. PNG preview/download includes selected deck or a top-eight comparison; art failure leaves data intact. Admin-only batch RPC reads existing rankings without new official scraping or data changes. Date ranges beyond retained history may have no data.

## v2.10.1 Deck browser regression fix
Remove the accidentally copied Tier leaf validation from the deck browser action, which uses subgroup instead; validate leaf in the Tier action where it is declared. No data or rule changes.

## v2.11.0 Weighted ranking
Adds an independent weighted TOP16 metric to Tier, comparison, weekly trends and exports. Default weights 10/6/4/2/1; browser-local custom positive integer weights 1–100 in nonincreasing order. Mutually exclusive final rank bands derived from cumulative TOP4/TOP8, avoiding duplicate counts. Total denominator includes all classified/unknown complete decks; Tier relative thresholds unchanged. Average score is per complete placing deck, not win rate. Trend RPC now returns TOP4 alongside TOP8; no official scraping or recognition changes.

## v2.12.0 Automatic insight cards
Adds a top-of-trend overview of weighted leaders, share movers and highest mean among decks with at least 10 placements. Select a deck and either period to see paired counts/shares, single-period weighted rank and environment mean, exclusive final-rank contribution, deterministic descriptive summaries and a 1600×1000 PNG. Uses the existing trend response and shared custom weights without new database calls or AI services. Suppresses trend judgments for overlapping or missing periods and small samples; warnings describe missing/retained data. Thresholds 30 complete samples per period, 10 combined deck placements, 0.1 percentage point are descriptive only. No win-rate or match-up inference.

v2.12.0 follow-up: adds actionable research suggestions based on peer comparisons and sample-aware average weighted points (20 placing decks minimum for stronger suggestions). Different-length or reverse-ordered periods do not receive trend direction judgments. PNG includes the research suggestion (1600×1110).

v2.12.0 follow-up: DP（平均 CSP） = recorded CSP / complete placing decks, shown in all Tier modes, trend comparisons, insight summaries and all three PNG exports. Missing/zero deck samples display a dash; missing positive CSP can depress the recorded average. No new ranking mode, backend calls or change to existing Tier thresholds.

v2.12.0 UI follow-up: prefix DP（平均 CSP） display labels with 🔥 in Tier, trend and insight views and PNG exports; formulas unchanged.

v2.12.0 UI follow-up: plain-text DP（平均 CSP） in the overall Tier metrics and selected deck detail summary. Detail CSP sums all matching placements including selected leaf, not paginated rows. Flame icon remains on ranking cards. No ranking formula changes.

## v2.13.0 Card adoption trends
Third construction-analysis view compares two independent dates (last two complete weekends by default), four consecutive seven-day bins, and current TOP4 versus ranks 5–16. Same main/leaf, environment, division, event and print/name settings as existing usage. Batch read-only RPC counts each card per placing deck; missing samples are unavailable, not zero. Automatic rule-based highlights, research advice, recognized ACE SPEC shifts, copy counts, sample thresholds and PNG preview. No official scraping, API charges or changes to existing recognition.

Follow-up: a two-complete-day shortcut is available when the previous weekend has no stored data. Current TOP4 vs 5–16 advice remains independent of the two-period sample warning.

v2.13.0 timeout follow-up: preaggregate card period statistics once, materialize name/print mappings within the RPC, serialize construction reads per browser and discard obsolete queued work. Database API timeouts display a specific message. No global timeout or access changes.

## v2.14.0 Quick catalog update
TW compares complete official deck-builder standard IDs against stored cards, cross-checks search count and first page, imports missing only. JP samples five pages and official product codes against a full same-month baseline; changes, missing baseline or pending sweep trigger full scan. Sampling cannot prove all pages unchanged. Existing editor legality validation and pause/resume retained.

v2.14.0 follow-up: unavailable JP product links no longer prevent recording a full-sweep baseline. Compare sample page IDs as unordered sets, disclose unavailable product checks, and log full-sweep fallback reasons. Quick checks are still sampling, not full ID verification.

v2.14.0 follow-up: exclude legacy JP X30/Y30 starter series from automatic new-environment discovery only; retain their card data. Card effect backfill panel uses a closed-by-default details element with existing controls and status preserved.

## v3.0.0 International foundation
Separate admin-only International page and Edge Function, private RLS cache. Limitless Labs public browser endpoints, explicit refresh, cached source timestamps, RK9 links for verification. Age divisions isolated; source archetype usage, conversion and match win rates, ranks and public individual 60-card lists, per-round accumulating matchup summaries. English card names, no official CP/DP or scheduled import yet. JP/TW modules unchanged except verified Steven Beldum/Metang print/name mapping. Source interface undocumented; review terms and rate limits before recurring automated imports.

v3.0.0 localization follow-up: Traditional Chinese display names for cached international event locations, event types, all currently cached archetypes and common card names including the tested 60-card deck. Unmapped names retain English with a pending marker. Original event IDs, deck grouping keys, card identities and results are unchanged. Name labels do not establish equivalent prints, effects or legal status.


v3.0.0 international browsing follow-up: click an archetype to view its ranked individual builds, four per page, sequentially load published 60-card deck previews and reuse cache. Card grid uses original English set/collector-number images with missing-image fallback and Chinese labels. No bulk imports or backend changes; no claim of equivalent TW print matching.

## v3.1.0 International UI optimization

Separate international event card list and detail route, source archetype browsing, and international region under Environment Analysis. Existing Japan analysis and Taiwan entry remain intact. International source identifiers/names are authoritative; Traditional Chinese is display-only, unmapped names remain original. Single-event Tier uses source participation count relative to the most-used identified archetype, not Japan CSP. Match analysis remains explicit per round. Cross-event aggregate analysis, average construction and trend analysis are not yet implemented. No backend or local recognition-rule changes.


v3.1.0 international player browsing follow-up: show source-public player name and country in deck tiles, standings and deck detail; retain source spelling, use Traditional Chinese country labels and explicit missing-value fallbacks. Search names, country, placement and deck; paginate 16 players with top/bottom navigation. Serial thumbnail requests remain paced, reuse cache and cancel stale page work without blocking browsing. No additional player identity enrichment, recognition rules or backend changes.

## v3.1.1 event card readability

Shared date bands, weekday labels, date grouping, stronger division badges, stable environment palette for Japanese event cards and environment controls. International dates use source civil-date ranges, with original text preserved if unparsed; international footer displays source season, not assumed Japanese releases. No data source, ranking logic or backend changes.

v3.1.1 layout follow-up: B layout places event type beside the year in date band and region/country beside division. Japan retains date groups; international cards use a continuous grid and compact single-line source date ranges, with responsive column widths. Version unchanged.

v3.1.1 special-event follow-up: recognize explicit null player/round metadata and verify whether the selected division has standings; show source-availability notice instead of zero statistics or a generic error. Do not cache missing details; retain valid existing cache. Detail view can switch division directly. No inference of event cancellation or automatic cross-division substitution.

## v3.1.2 Japanese placement labels

Display champion, runner-up, top 4, top 8 and top 16 in Japanese deck cards and deck detail. Original numerical placements, sorting, points and analysis remain unchanged. International placements remain unchanged.

## v3.1.3 International event abbreviations

Add R賽, SPE, IC and WCS to international event type labels; retain existing LAIC/EUIC/NAIC/OCIC event titles. Source event types, IDs, filtering, and analysis remain unchanged.

## v3.1.4 International card names

Expanded international English → Traditional Chinese card name dictionary using cached international deck names and cross-checking official Taiwan catalog names. New mapping is name-only, not print/effect equivalence. Unverified names retain pending status.

- Academy at Night → 夜間學院 — https://asia.pokemon-card.com/tw/card-search/detail/10646/
- Adventure Lantern → 冒險提燈 — https://asia.pokemon-card.com/tw/card-search/detail/19614/
- Air Balloon → 氣球 — https://asia.pokemon-card.com/tw/card-search/detail/13024/
- Annihilape → 棄世猴 — https://asia.pokemon-card.com/tw/card-search/detail/11242/
- Applin → 啃果蟲 — https://asia.pokemon-card.com/tw/card-search/detail/10295/
- AZ's Tranquility → AZ的平和 — https://asia.pokemon-card.com/tw/card-search/detail/18495/
- Bayleef → 月桂葉 — https://asia.pokemon-card.com/tw/card-search/detail/14024/
- Bianca's Devotion → 白露的真心 — https://asia.pokemon-card.com/tw/card-search/detail/10241/
- Black Belt's Training → 空手道王的演練 — https://asia.pokemon-card.com/tw/card-search/detail/12213/
- Boomerang Energy → 回力鏢能量 — https://asia.pokemon-card.com/tw/card-search/detail/10313/
- Brave Bangle → 猛攻手鐲 — https://asia.pokemon-card.com/tw/card-search/detail/13110/
- Briar → 白蕾雅 — https://asia.pokemon-card.com/tw/card-search/detail/10995/
- Budew → 含羞苞 — https://asia.pokemon-card.com/tw/card-search/detail/11526/
- Bug Catching Set → 捕蟲組合 — https://asia.pokemon-card.com/tw/card-search/detail/10508/
- Celebi → 時拉比 — https://asia.pokemon-card.com/tw/card-search/detail/11287/
- Chi-Yu → 古玉魚 — https://asia.pokemon-card.com/tw/card-search/detail/10265/
- Chikorita → 菊草葉 — https://asia.pokemon-card.com/tw/card-search/detail/14023/
- Cook → 西餐廚師 — https://asia.pokemon-card.com/tw/card-search/detail/11361/
- Cornerstone Mask Ogerpon ex → 厄鬼椪 礎石面具ex — https://asia.pokemon-card.com/tw/card-search/detail/10479/
- Crustle → 岩殿居蟹 — https://asia.pokemon-card.com/tw/card-search/detail/12666/
- Dipplin → 裹蜜蟲 — https://asia.pokemon-card.com/tw/card-search/detail/10296/
- Drapion → 龍王蠍 — https://asia.pokemon-card.com/tw/card-search/detail/18028/
- Dudunsparce ex → 土龍節節ex — https://asia.pokemon-card.com/tw/card-search/detail/12541/
- Dwebble → 石居蟹 — https://asia.pokemon-card.com/tw/card-search/detail/12665/
- Enamorus → 眷戀雲 — https://asia.pokemon-card.com/tw/card-search/detail/10286/
- Energy Recycler → 能量回收器 — https://asia.pokemon-card.com/tw/card-search/detail/12589/
- Enriching Energy → 富裕能量 — https://asia.pokemon-card.com/tw/card-search/detail/11094/
- Eri → 枇琶 — https://asia.pokemon-card.com/tw/card-search/detail/10214/
- Ethan's Ho-Oh ex → 阿響的鳳王ex — https://asia.pokemon-card.com/tw/card-search/detail/12678/
- Festival Grounds → 祭典會場 — https://asia.pokemon-card.com/tw/card-search/detail/10513/
- Flutter Mane → 振翼髮 — https://asia.pokemon-card.com/tw/card-search/detail/10199/
- Genesect → 蓋諾賽克特 — https://asia.pokemon-card.com/tw/card-search/detail/10622/
- Gladion's Final Battle → 格拉吉歐的決戰 — https://asia.pokemon-card.com/tw/card-search/detail/19220/
- Goldeen → 角金魚 — https://asia.pokemon-card.com/tw/card-search/detail/10440/
- Gravity Gemstone → 重力之玉 — https://asia.pokemon-card.com/tw/card-search/detail/10990/
- Gravity Mountain → 引力山岳 — https://asia.pokemon-card.com/tw/card-search/detail/11286/
- Grookey → 敲音猴 — https://asia.pokemon-card.com/tw/card-search/detail/10422/
- Growing Grass Energy → 增強【草】能量 — https://asia.pokemon-card.com/tw/card-search/detail/18055/
- Hand Trimmer → 手部修剪器 — https://asia.pokemon-card.com/tw/card-search/detail/17124/
- Handheld Fan → 手持循環扇 — https://asia.pokemon-card.com/tw/card-search/detail/10509/
- Hydrapple ex → 蜜集大蛇ex — https://asia.pokemon-card.com/tw/card-search/detail/10907/
- Iron Thorns ex → 鐵荊棘ex — https://asia.pokemon-card.com/tw/card-search/detail/10280/
- Jamming Tower → 阻礙之塔 — https://asia.pokemon-card.com/tw/card-search/detail/10514/
- Jirachi ex → 基拉祈ex — https://asia.pokemon-card.com/tw/card-search/detail/19993/
- Jumbo Ice Cream → 超大冰淇淋 — https://asia.pokemon-card.com/tw/card-search/detail/14391/
- Kieran → 烏栗 — https://asia.pokemon-card.com/tw/card-search/detail/10510/
- Kyurem → 酋雷姆 — https://asia.pokemon-card.com/tw/card-search/detail/10629/
- Lana's Aid → 水蓮的照顧 — https://asia.pokemon-card.com/tw/card-search/detail/10311/
- Legendary Pyroduct → 傳說的熔岩洞 — https://asia.pokemon-card.com/tw/card-search/detail/19623/
- Lillie's Pearl → 莉莉艾的珍珠 — https://asia.pokemon-card.com/tw/card-search/detail/12555/
- Lucky Helmet → 幸運頭盔 — https://asia.pokemon-card.com/tw/card-search/detail/10307/
- Lumiose City → 密阿雷市 — https://asia.pokemon-card.com/tw/card-search/detail/18054/
- Mega Skarmory ex → 超級盔甲鳥ex — https://asia.pokemon-card.com/tw/card-search/detail/18031/
- Meganium → 大竺葵 — https://asia.pokemon-card.com/tw/card-search/detail/14025/
- Mist Energy → 薄霧能量 — https://asia.pokemon-card.com/tw/card-search/detail/11711/
- Moltres → 火焰鳥 — https://asia.pokemon-card.com/tw/card-search/detail/14332/
- Munkidori → 願增猿 — https://asia.pokemon-card.com/tw/card-search/detail/10469/
- Nighttime Mine → 夜間礦山 — https://asia.pokemon-card.com/tw/card-search/detail/14848/
- Passimian → 投擲猴 — https://asia.pokemon-card.com/tw/card-search/detail/11061/
- Pecharunt → 桃歹郎 — https://asia.pokemon-card.com/tw/card-search/detail/11255/
- Pokémon Center Lady → 寶可夢中心的姐姐 — https://asia.pokemon-card.com/tw/card-search/detail/1385/
- Precious Trolley → 貴重手推車 — https://asia.pokemon-card.com/tw/card-search/detail/11150/
- Prism Energy → 稜鏡能量 — https://asia.pokemon-card.com/tw/card-search/detail/13028/
- Psyduck → 可達鴨 — https://asia.pokemon-card.com/tw/card-search/detail/12849/
- Rabsca → 蟲甲聖 — https://asia.pokemon-card.com/tw/card-search/detail/11189/
- Rellor → 蟲滾泥 — https://asia.pokemon-card.com/tw/card-search/detail/11188/
- Risky Ruins → 險惡廢墟 — https://asia.pokemon-card.com/tw/card-search/detail/14020/
- Rosa's Encouragement → 鳴依的勉勵 — https://asia.pokemon-card.com/tw/card-search/detail/18052/
- Sacred Ash → 聖灰 — https://asia.pokemon-card.com/tw/card-search/detail/12714/
- Seaking → 金魚王 — https://asia.pokemon-card.com/tw/card-search/detail/10441/
- Smoochum → 迷唇娃 — https://asia.pokemon-card.com/tw/card-search/detail/11048/
- Spiky Energy → 扣殺能量 — https://asia.pokemon-card.com/tw/card-search/detail/12562/
- Surfer → 衝浪手 — https://asia.pokemon-card.com/tw/card-search/detail/11091/
- Tapu Bulu → 卡璞・哞哞 — https://asia.pokemon-card.com/tw/card-search/detail/10588/
- Tapu Koko ex → 卡璞・鳴鳴ex — https://asia.pokemon-card.com/tw/card-search/detail/12116/
- Tasty Rice Ball → 美味飯糰 — https://asia.pokemon-card.com/tw/card-search/detail/19613/
- Team Rocket's Factory → 火箭隊的工廠 — https://asia.pokemon-card.com/tw/card-search/detail/12847/
- Team Rocket's Transceiver → 火箭隊的接收器 — https://asia.pokemon-card.com/tw/card-search/detail/12840/
- Telepathic Psychic Energy → 感應【超】能量 — https://asia.pokemon-card.com/tw/card-search/detail/18056/
- Tera Orb → 太晶珠 — https://asia.pokemon-card.com/tw/card-search/detail/11143/
- Thwackey → 啪咚猴 — https://asia.pokemon-card.com/tw/card-search/detail/10423/
- Tool Scrapper → 道具拆除器 — https://asia.pokemon-card.com/tw/card-search/detail/13108/
- Wondrous Patch → 奇跡修正檔 — https://asia.pokemon-card.com/tw/card-search/detail/14121/
- Xerosic's Machinations → 庫瑟洛斯奇的企圖 — https://asia.pokemon-card.com/tw/card-search/detail/10644/
- Zeraora → 捷拉奧拉 — https://asia.pokemon-card.com/tw/card-search/detail/10820/

- Hilda → 鬥子 — https://asia.pokemon-card.com/tw/card-search/detail/13113/
- N's Plan → N的謀劃 — https://asia.pokemon-card.com/tw/card-search/detail/13025/

## v3.2.0 International cross-event analysis

New independent aggregate view: environment, division, event type, custom dates, source main/leaf groups; weighted Tier, card adoption/average counts, individual lists, per-event trend table, matchups, Tier PNG. Source data only, explicit missing/partial coverage. Uses existing authenticated cloud cache with sequential bounded batches (12 event-divisions, 16 decklists, 12 rounds). Date boundaries: observed 30th Celebration events from 2026-09-26 (Frankfurt/Brisbane), Delta Reign from 2026-11-20 (LAIC); older dates unassigned. These are initial research boundaries, not universal legality dates. Single-event analysis stays available. International environment settings now use the existing cloud research_environment table (INT market); manual editing only, no international automatic product sync or automatic backfill. No historical deletion.

Database setup: extend research_environment_market_code_check to allow INT and seed two initial international environment definitions; see supabase/international-environment-setup.sql. The jp-research function's existing admin-protected environment_save action accepts INT; sync remains JP/TW only.

v3.2.0 follow-up: international cross-event deck thumbnails and buttons open an independent authenticated detail route; browser back, site back and explicit return restore aggregate state, filters, pagination and scroll. Opening detail pauses any active batch without discarding completed work. State stays in the current browser session, not persisted across full reloads.

## v3.3.0 Capacity monitor and international archive

Admin-only PostgreSQL size monitor (decimal MB, 500 MB reference; not invoice/disk/egress measurement). Capacity thresholds 250/350/400 MB; archive requests check live capacity before source fetch and pause at 400 MB. Manual season-scoped archive: completed events, all divisions' metadata, standings and source classifications; JR/SR published full decklists only. MA decks and pairings remain on-demand. Retain existing cache without TTL or automatic deletion, do not overwrite nonempty standings/classifications with empty refresh results. Existing decklists are skipped using a service-role-only manifest RPC. Archive stops when leaving page or signing out, and can resume in session or restart from cache. No scheduled downloads; no card images stored. SQL setup in supabase/international-archive-setup.sql; admin authorization remains in international-research.

## v3.3.1 Event update layout

Move international batch archive to the event update page after Japanese update controls; remove misleading last-viewed-event metrics; add Today and Last 2 Days shortcuts using existing Japan civil-date inclusive range logic. Capacity monitor shortcut now opens the update page and expands the archive panel. Existing data and backend unchanged.

## v4.0.0 Three-market deck editor

Import international deck data and LIVE English text into editable personal drafts. Preserve original source cards separately from edits and conversions; existing JP/TW imports retained. English print resolution uses Limitless explicit cross-print links plus local JP/TW catalog bridges and Taiwan official standard validation. No name-only substitution. Unresolved cards remain unchanged and prevent incomplete English output. English output format is compatible in principle with LIVE/RK9; client import, card ownership and event legality not automatically verified. The lookup is on demand, not a complete mirrored English catalog. SQL migration adds source_cards and EN market; RLS unchanged.

English print lookups are stored on demand for 24h freshness in the existing private intl_labs_cache (printing:*:print:*); write skipped at 400 MB. Basic energy with no printing in imported text defaults to a known MEE type printing; original physical version cannot be inferred. LIVE import supports both distinct-card and total-card category headers. English export merges identical print rows and uses distinct-card headings. No client-side secrets.

v4.0.0 follow-up: reviewed Taiwan Dawn MTL 20 / M-P 84 effect-equivalent reprints use the existing M2 77 cross-market bridge, guarded by exact catalog IDs and effect fingerprint. Editor English export allows partial confirmed lists with actual card total and separate missing-card diagnostics. Full source imports still require 60 cards; partial lists are not asserted valid for tournament submission.

v4.0.0 follow-up: English editor export prefers verified recent international printing links instead of the first historical entry. Reviewed ordinary reprints Boss's Orders MEG 114, Judge POR 76, Ultra Ball MEG 131 are prioritized when present in the source print group. Legacy English cache results are bypassed and refreshed; modern cached results remain reusable. Original cards and tournament data stay unchanged. Recent set preference is not a LIVE compatibility or tournament legality guarantee; future sets require list maintenance.

## v4.0.1 Site icon

Use the new text-free blue card icon for the login and sidebar brand, browser favicon, iOS home screen and web shortcut metadata. Icon is a local 192px PNG. Existing pinned shortcuts may need to be removed and recreated to refresh their icons. No data or application logic changes.

## v4.1.0 International player research

Admin-only player directory, per-account favorites and notes, new-event marker from newly archived standings, history, deck usage, individual match records and aggregated matchups, historical deck comparison (2–3), full deck view with existing transfer actions. Identity uses Labs player_id; event-local tp_id used for rounds. History only covers locally collected standings, no speculative cross-source player matching or automatic notification. Round/deck fetch on demand; no card images stored. Apply supabase/international-player-research.sql then deploy international-research. RLS enabled; service role only SQL access; owner derived from verified auth user. No destructive migration.

## v4.1.1 Weighted Tier display

Show all five weighted score contributions (including zero) below the proportional bar, full card width; always-visible color legend follows custom weights. No changes to scoring, database, or PNG export layout.

v4.1.1 follow-up: redesign PNG export with four landscape tiles per row, larger readable labels, web-style Tier colors, DP, finish counts, full-width weighted score bar and all five contributions plus dynamic legend. Export remains Tier 1–4 only and preserves existing image loading and output limits.

v4.1.1 follow-up: export reuses only origin-clean loaded card images, falls back to existing authenticated image relay on HTTP/CORS/format/decode failures, retries missing images twice with lower concurrency, reports affected deck names, and offers re-export. No database or relay authorization changes.

## v4.2.0 Tier placement filter

Filter Japanese Tier detail by exact placement bands, combined with existing date, division, environment and sub-build filters before pagination. Filtered count and DP use matching decks. Navigation restores the rank filter. Overall Tier ranking and construction analysis remain unchanged. New restricted RPC keeps the old function intact.

## v5.0.0: invited research members

Google email allowlist, verified Google identity, live database role checks per protected request, private account decks and favorites. Management APIs deny members by default; no rule definitions or manual classifications exposed to members. Existing owner access is retained. Member international lookups prefer cache and cannot force refresh or archive. Per-account weighting preferences are stored locally on the device. No automatic member invitation or public access. Deploy migration then four Edge Functions and frontend together; existing owner and sample compatibility retained.


v5.0.0 follow-up: optional 80-character administrator-only membership notes; add/edit/clear notes without changing access status. Existing accounts start with empty notes; disabling/re-enabling preserves notes, removal deletes the allowlist entry and its note but not personal decks or favorites. Apply `supabase/member-note-v500.sql` before deploying the updated `jp-analysis` and frontend.


v5.0.0 follow-up: initialize international event list/detail and international environment division after successful login (administrator JR, invited member MA). Manual changes remain available for the current session; navigation does not reset selection. No permission or database changes.


## v5.0.1: indexed card mapping snapshots

Card catalog lookup and status use service-only indexed cache tables instead of repeatedly scanning the mapping views. Original matching rules and manual overrides remain intact. Statement-level dirty triggers cover JP/TW catalog and JP deck changes; a Supabase pg_cron worker checks every 5 minutes and atomically refreshes only changed snapshots. Freshness is eventual (normally up to five minutes plus refresh time); a failed refresh retains the previous snapshot and retries at the next scheduled run. One retry for transient event mapping read failures. Apply migration before deploying jp-card-catalog; no source-deck data or membership changes.


## v5.0.2: Japanese official access handling

Japanese event list uses a five-minute successful-result cache scoped by date range and event type (in-memory, eight entries, cleared on logout). Explicit official refresh remains available; 403/429, visible challenge responses and opaque browser fetch/CORS failures stop automatic retry and apply a local cooldown of at least 60 seconds, honoring visible Retry-After for 429. No bypass or proxy. Prior same-scope and partial candidates are retained on failure but marked incomplete. Batch stop reason is shown and persisted data remains untouched. Existing card catalog cache, roles and member notes retained.


## v5.1.0: International automatic updates

An administrator-only scheduler panel shows the next upcoming event, Taiwan-time planned first check, cloud status, current group progress, schedule, and recent logs. Original manual controls remain available. Supabase pg_cron checks local state every 5 minutes and dispatches the authenticated worker only when due. The public Limitless Upcoming page is refreshed weekly; its dated non-Japan standard events schedule local 08:00 checks using IANA zones (unknown zones use 00:00 UTC as a clearly labeled fallback). Labs utc_start takes precedence when available. Live metadata is targeted at 30-minute intervals and post-event checks at 60-minute intervals, with groups processed in bounded batches and incomplete data revisited within an approximately seven-day post-event window. JR/SR public 60-card lists are filled in bounded batches; MA full decks and rounds remain on-demand. Stop early when all eligible data is complete, preserve previous caches on source failure, pause on source restriction/capacity, and share per-cache-key leases between manual and automatic fetches. A 400 MB DB capacity limit applies to automatic archival. The worker authenticates with a random Vault-held token validated via a service-role-only hash RPC; interactive requests retain verified user and role checks. Apply migration before deploying international-research (verify_jwt=false, explicit authentication for all requests). Enable via admin controls or service-only control RPC. The actual source publication time and date-only estimates are not guarantees; no official Japanese/Taiwan update changes.


## v5.1.1: authorized member deck details

Allow admin and authorized members to open shared Japanese deck detail cards from Tier, event deck browser and construction detail lists. Sample and unauthenticated roles remain blocked. Use indexed v5.0.1 mapping caches in deck_detail. Hide admin-only event backfill controls from members. Member imports/conversion needing uncatalogued cards show explicit administrator backfill instructions rather than attempting privileged catalog writes. No change to member allowlists, database permissions, or international automation.


## v5.1.2: Faster international deck previews

International browsing fetches up to 16 existing, complete, published deck records in one authenticated cache-only API call. The batch validates event/division/player IDs and current published standings before returning cached deck data. No source requests or writes are performed by the batch; actual cache misses retain sequential paced lookup and existing source restrictions. Both members and admin can read, unauthorized access remains blocked. Existing automatic archive, manual updates and capacity controls are unchanged.


### v5.1.2 follow-up: Japan deck browser and card search performance
Private precomputed catalog and classification caches, generation invalidation on source-table writes, five-minute refresh and live-query fallback whenever stale. Existing query semantics and permissions preserved. Series and product queries run in parallel; card search does not wait for series loading. Apply migration and initialize with `select analysis_private.research_cache_refresh_v513();` before deploying jp-research.


## v5.2.0: International deck layout zoom

Click a loaded international deck thumbnail in event browsing or construction analysis to open a native dialog with the same ordered card grid and copy counts, loading larger card images on demand. Desktop uses eight columns; narrow portrait screens use four for readability. The thumbnail replaces the complete-deck button in event and construction card lists. Published decks awaiting loading can be clicked to fetch on demand. Player research remains separate. The dialog includes the existing English export, deck editing and Taiwan conversion actions and collapsible card details. Keyboard, backdrop, sticky close button and existing navigation history supported. No extra deck-data requests, database/schema or member permission changes.


### v5.2.0 follow-up: individual international card images
International deck zoom displays the complete layout, followed by a separate individual-card image grid (six columns on desktop, three on narrow screens), with card names, print numbers, quantities and the shared card-image gallery. The optional text list and deck actions remain. Uses existing loaded deck data and lazy image loading; no backend or database change.


### v5.2.0 follow-up: simplify Japanese event deck cards
Remove redundant detail and direct conversion buttons from the event deck list. Thumbnail or rank opens the existing deck dialog, including when thumbnails are hidden/unavailable. Keep copy code, editor and official list; conversion remains in the editor. Dialog controls and other pages are unchanged.


### v5.2.0 follow-up: mobile Japanese event card actions
On screens up to 700px, copy and edit buttons share one equal-width row with compact labels and a 44px minimum touch height; the official link remains below. Desktop and other pages are unchanged.


## v5.2.1: Japanese full-width deck and display-only Chinese art
Reconstruct the original recorded deck order/counts in a full-width grid, with a link to the Japanese official composite. Individual cards use a wider borderless layout. Chinese mode prefers exact Taiwan print art, then verified equal-effect reprints or same-type basic energy using the authenticated display-only lookup; unknown cards retain original art with a visible label. No deck composition, editor conversion or standard legality changes. Apply the display-image migration before deploying jp-research.

Release correction: the Japanese layout and Chinese card image changes are a separate patch release, not a continuation of the international deck zoom feature. Earlier Japanese event button refinements are included in this release.


### v5.2.1 follow-up: borderless Japanese event thumbnails
Event-detail list previews are reconstructed from complete recorded card lists using lazy-loaded original print images, preserving card order and counts. The full deck dialog still handles language mapping. No extra deck-data API calls. Incomplete records or image errors use the original official composite. Other deck browser lists without full card data are unchanged.


### v5.2.1 follow-up: restore official composite and crop margins only
Replace the reconstructed event previews and modal composite with the original single official image. CSS trims approximately 4.5% of source width on both sides and a small top/bottom margin without changing the original artwork, counts, or image aspect ratio. Restore the original dialog dimensions and individual-card layout. Existing Chinese individual-card image mapping remains. The list needs one image per deck again; no extra backend calls or database changes. Other deck browser pages are unchanged.


### v5.2.1 follow-up: mobile composite preview loading
Restore a fixed 1.55 aspect-ratio preview slot to avoid zero-height lazy images on mobile. Eager-load the normal first 16 official composite images, retain lazy loading for longer lists, and show loading/error text in the reserved slot. Original single-image crop, modal and individual-card mapping are unchanged.


## v5.2.2: Faster Japanese event detail loading
Combine the event, rankings and deck records into one read-only SQL snapshot RPC, instead of three sequential REST queries. Existing authorization, data fields, missing-deck handling and live freshness remain unchanged. No client cache, image changes or UI changes. Apply migration before deploying jp-analysis.


## v5.2.3: Allow zero rank weights
Tier and trend accept integer weights 0–100 in descending order, with at least one positive value. Zero contributes no weighted points, but the original placing records, CSP, and average denominator remain unchanged. Blank fields are invalid, and zero-total periods show an explicit unavailable-share message. Existing defaults and account-local persistence remain unchanged.


## v5.2.4: International thumbnail pagination responsiveness
Run cache-only page batches immediately instead of waiting behind the serial external-source preview queue. Abort superseded cache batches where supported; stale results remain guarded by session/event/page tickets. Only actual missing decks use the existing paced queue, preserving external-source limits. No database, permissions, or visual changes.


## v5.2.5: Hide disabled rank bands in weighted charts
Hide zero-weight bands from the weighted chart legend, tooltip and score boxes in the Tier view and exported Tier image. Remaining boxes evenly fill the width. Active bands with a zero result still show 0 points. Settings, source ranking records, averages and calculations remain unchanged.


## v5.2.6: Four-deck parallel first-load previews
Keep the existing cache-only page batch (up to 16). For uncached published decks, fetch up to four simultaneously, render each as it completes, and pause 900 ms between groups. The existing source queue prevents overlapping automatic groups across pages. Stop subsequent batches on rate limits, access restrictions, timeouts, capacity protection or concurrent-update errors; no automatic retries. Existing in-flight per-deck deduplication, session/page guards, source leases and storage behavior remain unchanged. No historical prefetch or database migration.


## v5.2.7: Deck editor composite preview and PNG
Keep the existing editable card groups, controls and drag order. Add a read-only nine-column white-background deck composite below the editor, with centered white circular quantity badges and no title banner. Preview and PNG share the same logical card geometry and current editor order/counts, including distinct printings; missing images retain card name and count. Move copy list, PNG export and official deck builder link into the sticky editor toolbar; remove the Taiwan card ID copy button. No database or mapping changes.

### v5.2.7 follow-up: fit the editor composite on desktop
Cap preview width at 920 CSS pixels and reduce further based on actual editor viewport and sticky header/toolbar height, preserving card proportions and all rows. Refit on card-count and responsive size changes. Mobile preview and PNG export geometry/resolution remain unchanged.

### v5.2.7 follow-up: slightly enlarge desktop composite
Raise desktop cap to 1020 CSS pixels, reduce the height reserve from 76 to 28 pixels and trim the preview section's vertical padding. Preserve fit-to-viewport sizing, mobile behavior and PNG rendering.


## v5.2.8: Main-category editor opens separately
New and Edit open a dedicated nested dialog instead of an inline form below the family list. Keep list scroll position, use visible editor title and sticky save/cancel controls, show validation/errors inside the editor and prevent closing while saving. Existing grouping, card art, authorization and data logic remain unchanged.


## v5.3.0: Delegated administrator roles
The existing protected app_metadata administrator is the highest administrator. Authorized verified Google members can be assigned member/admin via the owner-only membership API. All existing member records default to member. Delegated admins keep existing data management capabilities but cannot list, change, or remove membership. Owner capability is checked server-side independently of admin status. Deploy preparation migration, then jp-analysis, then role activation migration; do not activate before the owner gate is deployed. Personal decks and favorites remain account-isolated. New delegates default to Masters, owner retains Juniors.


## v5.3.1: Navigation order
Move International events above Taiwan events in the shared sidebar. All existing navigation destinations and access restrictions remain unchanged.


## v5.8.1: Verified duplicate Taiwan card print mapping
Preserve existing unique and manually verified mappings. For duplicate strict candidates with the same set, collector number, HP and illustrator, select one representative Taiwan card only when every candidate has a complete gameplay record, the same Taiwan name and effect fingerprint, and a valid official image; select the highest numeric card ID deterministically. Ambiguous candidates remain unmapped. Refresh the existing service-only mapping cache atomically. Distinguish failed supplemental image lookups from a successful lookup without a confirmed match. Migration: `supabase/migrations/20261216002932_verified_duplicate_card_print_mapping_v581.sql`. Production verification: 519 newly mapped Japanese IDs, 5 ambiguous groups excluded, no duplicate mapping IDs; Japanese 48801 maps to Taiwan 18221 (MC 85/742).


### v5.8.1 follow-up: missing Japanese deck printings
Add an administrator-only targeted backfill button using a service-only read-only queue of archived Japanese deck card IDs absent from the catalog (192 at initial audit, including 8 reported Cynthia alternate printings). Fetch each exact official card through the existing editor_source validator, with pacing, pause/resume, no overwrite, and stop on access restrictions. Do not infer effects from names or fabricate missing catalog rows. Existing mapping cache refresh and authorization remain unchanged. The button requires an authenticated administrator to initiate the official-source import.


### v5.8.1 follow-up: same-print-number display fallback
Prefer the same set and collector number among verified effect-equivalent Taiwan candidates, then the same set, then other sets. Existing mappings retain priority. This display-only change does not modify the catalog import job or establish foil identity; identical collector numbers may still represent different foil patterns. Exact foil pairing requires independently verified variant metadata or image evidence.
