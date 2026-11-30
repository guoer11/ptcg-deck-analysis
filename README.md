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
