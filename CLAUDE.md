# CLAUDE.md

## Solana

- Keypair for Solana DApps store: `~/.config/solana/level-up-by-yourself.json`
- Public address: `D9SuHgVnCDGcN15CfYN7ahVoByUNAiYDzLvvbteKUvvB`

## Solana dApp Store Publishing

### Build & Publish Flow
1. `cd mobile && ./scripts/build-dapp-store.sh` — generates release keystore (if missing), builds signed APK (arm64-v8a for Seeker)
2. Update `cert_fingerprint` in `mobile/dapp-store/config.yaml` after generating a new keystore:
   ```bash
   keytool -list -v -keystore android/app/release.keystore -alias level-up-by-yourself -storepass levelup2026 | grep SHA-256
   ```
   Convert to lowercase, remove colons, paste into `config.yaml`.
3. `cd mobile && ./scripts/publish-dapp-store.sh` — validates, creates release NFT, and submits to Solana dApp Store
   - Script auto-detects first publish vs update
   - First publish: prompts for Publisher/App NFT creation, then `publish submit`
   - Update: skips NFT creation, uses `publish update`

### Version Bumping (required for each resubmission)
Update `versionCode` in **all three** places:
- `mobile/app.json` → `expo.android.versionCode`
- `mobile/android/app/build.gradle` → `defaultConfig.versionCode`
- `mobile/dapp-store/config.yaml` → `release.android_details.version_code`

### Critical: dapp-store CLI Defaults to Devnet
The `dapp-store` CLI defaults to `https://api.devnet.solana.com`. You **must** pass `-u https://api.mainnet-beta.solana.com` for production. The publish script handles this automatically.

### Critical: Publish Command Syntax
- First publish: `dapp-store publish submit` (not `dapp-store submit`)
- Update: `dapp-store publish update`
- Both require: `--complies-with-solana-dapp-store-policies --requestor-is-authorized`

### Required Assets
- `icon-512.png` (512x512) — required
- `banner-1200x600.png` (1200x600) — required
- `feature-1200x1200.png` (1200x1200) — optional, needed for Editor's Choice carousel
- `screenshot-*.png` — at least 1 required

### Known Issue: Debug Keystore Rejection
The dApp Store rejects APKs signed with the debug keystore ("dApp must be a production build"). The release build type in `build.gradle` must use `signingConfigs.release`, not `signingConfigs.debug`. After `expo prebuild --clean`, verify this hasn't been reverted.

### Release Signing Config
- Keystore: `mobile/android/app/release.keystore` (safe copy at `mobile/keystores/release.keystore`)
- Alias: `level-up-by-yourself`
- Credentials: `mobile/credentials.json` (used by EAS local builds)

### Review Timeline
- New submissions: 2-4 weeks (can be slow, ping Solana Mobile Discord `#dapp-store`)
- Updates: 1-2 business days
- No automated status notifications — check proactively

## Daily Agent Growth

Run manually from Claude Code whenever needed (once per day):

```bash
pnpm daily-growth
```

- Scans all agents in Supabase and applies passive dimension growth
- Growth is role-weighted: `medieval` agents grow Physical faster, `future` grows Technical, `modern` grows Mental
- Growth amount scales with the player's `ability_score` via `GROWTH_TIERS` multiplier
- Idempotent — safe to re-run, agents already grown today are skipped
- Script: `scripts/daily-growth.ts` | Growth logic: `scripts/daily-growth.ts:calculateGrowth`

## Tactical Battles / Squads / Raids

- Battles are server-authoritative sessions (`levelup_battle_sessions`). Engine: `src/lib/tactical/engine.ts` (pure, RNG-injected); service: `src/lib/tactical/battle-service.ts`; routes: `/api/battle/{start,turn,session/[id]}`.
- Apply SQL migrations in order in the Supabase SQL editor **before** deploying: `003_tactical_battles.sql` → `004_squads.sql` → `005_raids.sql`.
- `006_perf_rpcs.sql` adds read RPCs (`levelup_bootstrap`, `levelup_fight_counts_today`, `levelup_random_opponent_agent`, `levelup_raid_standings`). The app falls back to the old multi-query paths when they are missing, so it can be applied before or after deploying.
- `007_rankings_rpc.sql` adds `levelup_rankings` (top 100 computed in Postgres, ~0.3s vs 5–7s in JS). Rankings are served by `/api/rank` (`src/lib/rankings.ts`, falls back to the JS path if the RPC is missing), CDN-cached 2 min fresh + 24 h stale-while-revalidate, and the rank page shows the last cached copy instantly (`useRankings`). Don't page all agent dimensions from the browser.
- Migrations 006 and 007 are applied in production (2026-10-11).
- Set `SUPABASE_SERVICE_ROLE_KEY` in Vercel (production + preview, sensitive). Without it, routes throw when Supabase is configured.
- Balance constants live in `src/lib/tactical/constants.ts`; `src/lib/tactical/__tests__/balance.test.ts` enforces the targets. Re-run it after any tuning.
- Demo mode (no Supabase) cannot run full battles in the browser: demo data lives client-side while routes run server-side.
- Squads: `src/lib/squads.ts` (persistence, Elo, matchmaking), `src/lib/tactical/squad.ts` (engine), `/api/squad`, `/squad` builder page.
- Raids: `src/lib/raid/*`. Weekly cron `/api/cron/raid-weekly` (Monday 00:00 UTC, `vercel.json`) expires/pays the old boss and spawns the next one; requires `CRON_SECRET`.
- Raid difficulty: boss stats = 90th percentile of all agents (gear included) × `BOSS_STAT_MULT` (`bosses.ts`); boss damage × `BOSS_DAMAGE_MULT` in every phase (`raid-engine.ts`). Next boss HP aims for a day-6 kill (`nextBossHp` in `raid-cron.ts`, max 5× after an early kill). Rewards table lives in `src/lib/raid/rewards.ts` (client-safe, shown on `/raid`).
- Enable Supabase Realtime for `levelup_raid_bosses` and `levelup_raid_hits` (migration 005 adds them to the `supabase_realtime` publication; check Database → Replication). Without it `/raid` falls back to polling every 15s.
- Paid fight recharge: the client sends the payment signature to `/api/battle/recharge`, which verifies the transfer on-chain (`NEXT_PUBLIC_SOLANA_RPC_URL`, treasury, 0.05 SOL, < 15 min old) and records it in `levelup_fight_recharges`.
- The daily-growth cron also sweeps battle sessions abandoned for 30+ minutes and retries unfinished raid payouts.
- To spawn the first boss right after deploying, call the cron once: `curl -H "Authorization: Bearer $CRON_SECRET" https://<app>/api/cron/raid-weekly`.

## Gem Shop & Equipment

- Spec: `docs/superpowers/specs/2026-10-11-gem-shop-equipment-design.md`. Code: `src/lib/shop/*` (catalog, gems, shop-db/read, gear-db/read, shop-service, gear-service), routes `/api/shop`, `/api/shop/gems`, `/api/shop/buy`, `/api/shop/gear`, page `/shop`, `EquipmentPanel` on `/agents/[id]`.
- Gems are off-chain points: `levelup_gem_wallets` + `levelup_gem_ledger` (unique `ref` = idempotency) changed only via `levelup_gems_apply` (service role; refuses negative balances). Gem packs are verified on-chain (`verifySolPayment`) and credited once per signature.
- Prices/effects live in `src/lib/shop/catalog.ts` (no caps by design). Gear bonuses apply at battle time in `toSide` (`gearBonus`); fighters get gear via `withGear()`.
- Elixir growth logs use `narrative = "elixir:<itemId>"`; the daily growth job only treats `narrative IS NULL` logs as "already grown today".
- Migrations `008_gem_shop.sql` and `009_equipment.sql` must be applied in prod before deploying the shop.

## Agent NFTs

- Spec: `docs/superpowers/specs/2026-10-13-agent-nft-mint-design.md`. Code: `src/lib/nft/*` (metadata, render-avatar, verify-mint, eligibility, mint-service, nft-read), routes `/api/nft/{prepare,confirm}`, `MintNftPanel` on `/agents/[id]` (owner only).
- 0.08 SOL (`NFT_MINT_COST_SOL`) + Metaplex Core `create` go in **one** transaction built and partially signed by `/api/nft/prepare`; never split them. Memo `levelup:nft:<agentId>` keeps the payment from being redeemed elsewhere.
- `/prepare` reclaims an agent's pending reservation only after proving on-chain that its tx can't land (asset absent and block height past the row's `last_valid_block_height`). Don't replace this with a wall-clock TTL, because the blockhash is fetched after the Irys uploads. A wallet-signed authorization (`mint-auth.ts`, desktop only) gets the higher rate limit.
- One NFT per agent, frozen snapshot (agent keeps growing). Image = sprite rendered server-side to a 512×512 PNG (`renderAvatarPng`); attributes = role, 5 category totals, Total Power, all 50 dimensions. Trait names are permanent once minted.
- Setup: apply `010_nft_mints.sql`; fund a mint-authority keypair (pays Irys uploads); `NFT_MINT_AUTHORITY_SECRET=<base58> node scripts/create-nft-collection.mjs --network devnet|mainnet [--yes]`; set `NFT_MINT_AUTHORITY_SECRET` (sensitive), `NEXT_PUBLIC_NFT_COLLECTION_ADDRESS`, optionally `SOLANA_RPC_URL` / `IRYS_ADDRESS` in Vercel.
- Mint authority keypair: `~/.config/solana/level-up-nft-authority.json` (`Ek9Zox15W29s6FPdEgh1LVf1vxMAwuBvYadgWJCNi7uC`); its base58 secret is `NFT_MINT_AUTHORITY_SECRET` in Vercel (Production + Preview). Keep it funded for Irys uploads (funded 0.1 SOL on 2026-10-13).
- Collections: mainnet `CUZHQqJSpG7iYFfdyGiafQXP173X81ro1QEix5KG5oJ6` (set as `NEXT_PUBLIC_NFT_COLLECTION_ADDRESS`), devnet `4oTJA7oWMS7RrLoWGKV3NShTctRCeqxrya56aLf4Zk5r`. Both: 5% royalty to the treasury, created 2026-10-13.
- Metaplex deps are pinned to umi 1.5.x via `overrides` in `pnpm-workspace.yaml` (umi 1.6 needs a newer web3.js); `@noble/hashes@1.8.0` is a direct dep for mpl-core's peer. Don't bump them casually.

## Season Pass / Expeditions / Blink challenges

- Spec: `docs/superpowers/specs/2026-10-19-pass-expeditions-blinks-design.md`. The game never pays SOL to players; all rewards are in-game.
- Apply in prod before deploying: `011_season_pass.sql` → `012_expeditions.sql` → `013_blink_challenges.sql` (012 needs 008's `levelup_apply_growth` / `levelup_gems_apply`). Applied in production 2026-10-19.
- Grants are one transaction per claim: `levelup_pass_claim`, `levelup_claim_expedition` (claim + growth + gems + ticket). Caps are atomic RPCs with advisory locks: `levelup_start_expedition` (3 open per player), `levelup_blink_record_challenge` (5/day per wallet, 1/day per wallet+agent). Pass XP: `awardPassXp` (idempotent `ref`); every finished battle session awards XP after the response (`finalizeSession`).
- Seasons: 14 days from 2026-10-19 (`src/lib/pass/season.ts`). Premium 0.15 SOL, memo `levelup:pass:<season>`; the previous season's memo is accepted after a rollover.
- Payments: `checkTransfer` rejects a tx carrying more than one `levelup:` purpose memo (one payment, one product).
- Blinks: Solana Actions at `/api/actions/challenge/[agentId]` (+ `/result`), `/actions.json`, page `/challenge/[agentId]`, avatar `/api/agents/[id]/avatar`. Memo-only tx (`levelup:blink:<agentId>`), challenger pays only the network fee. `BLINK_CLUSTER` (default mainnet), optional `NEXT_PUBLIC_SITE_URL`. For X to unfurl Blinks, register the action with the Dialect registry after deploy.
- The new RPCs are exercised against PGlite (Postgres in WASM) in addition to the in-memory demo stores used by unit tests.

## Real Life / Class Evolution / Signature Moves / Story & Events / Shiny

- Ranked list these came from: `docs/ideas/2026-11-24-feature-ideas.md` (top 10, built 2026-11-24).
- Apply in prod before deploying: `014_real_life.sql` → `015_evolution.sql` → `016_story.sql` (014 and 016 need 008's `levelup_apply_growth` / `levelup_gems_apply`). Applied in production 2026-11-24. (Before 015, `getEvolutions` returns no evolutions so battles keep working.)
- **Real Life** (`/life`, `src/lib/life/*`, `/api/life/*`): habits (max 5, streak bonus +10%/day up to +50%), 3 daily real-life quests (same for everyone per UTC day), focus 25 min / meditation 10 min sessions timed by the server clock, manual step count. Honor system, so every grant goes through `levelup_life_grant`, which enforces `LIFE_DAILY_CAP` (6 stat points per player per UTC day, scaled down at the edge) under an advisory lock; `(player, kind, ref, day)` is unique.
- **Class Evolution** (`src/lib/evolution.ts`, `evolution-db.ts`, `evolution-service.ts`, `/api/agents/[id]/evolution`, `EvolutionPanel`): at role-category average `EVOLVE_AT` (80) the owner picks one of two permanent paths per role; +`EVOLUTION_BONUS` (3%) to two categories, applied in `toSide`. Stored in its own table (`levelup_agent_evolutions`), not a column, because anon can insert agents. Fighters get it via `withGear()`.
- **Signature Move**: any dimension at `SIGNATURE_AT` (200) renames the special (`specialName`) and multiplies it by `SIGNATURE_MULT` (1.1). The balance tests use 150-stat agents (strongest category 187.5), so keep `SIGNATURE_AT` above that or they change. `evolution.test.ts` holds evolved + signature vs equal stats to 52–68% on Auto.
- **Story & Events** (`/story`, `src/lib/story/*`, `src/lib/events/calendar.ts`): battle sessions with mode `story` (synthetic enemy, `defender_id` NULL, `state.stageId`), started via `/api/battle/start` with `{ mode: "story", agentId, stageId }`. Stages unlock in order; `levelup_story_clear` pays gems (ref `story:<player>:<stage>`) and growth on the first win only. Story fights skip the usual battle growth and Pass XP (attempts are unlimited). Seasonal events are yearly month-day windows; stage ids carry the year (`ev-<id>-<year>-<n>`).
- **Shiny** (`src/lib/shiny.ts`): 1 in 64, derived from the DB-assigned agent id (can't be forged from the browser, applies to existing agents). Cosmetic only.

## Agent stats are server-write-only

- `017_lock_agent_stats.sql`: anon can no longer UPDATE/INSERT `levelup_agent_dimensions` or call `levelup_increment_dimension`; `levelup_summon_agent` rejects starting stats outside 50 dims × 0–32.5 (`agent-init.test.ts` ties this to the constants). Deploy the matching code first: growth writes in `db.ts` (`applyAgentGrowth`, `saveBattleLog`, `savePvpBattleLog`, `saveGrowthLog`) use `getWriteClient()`, and `pnpm daily-growth` now needs `SUPABASE_SERVICE_ROLE_KEY` in `.env.local`.
- Never write stats with `getSupabase()` (the anon client): it fails since 017.
- `018_server_summon_tasks.sql` (additive) + `019_lock_player_writes.sql` (apply after deploying): summons go through `/api/summon` (`src/lib/summon-service.ts`; stats rolled server-side; free summon = 7-day cooldown checked under a row lock; paid = 0.1 SOL verified on-chain with memo `levelup:summon:<wallet>`, signature recorded once in `levelup_summon_payments`), daily tasks through `/api/tasks/complete` (`levelup_complete_task`, once per task per UTC day). 019 removes anon UPDATE on players, anon INSERT on agents / task completions / battle logs / growth logs, and anon EXECUTE on `levelup_summon_agent`, `increment_ability_score`, `levelup_pvp_increment`. The browser may still create its player row and log Seeker tasks.
- Agent names are unique game-wide (`levelup_agents_name_key`): `/api/summon` answers 409 `name_taken`, and the whole summon (payment record included) rolls back, so the player can retry with the same payment.
- While the sign-in switch is at `count`, routes still trust the `walletAddress` in the request, so anyone can act as any player (within the game's rules). See "Sign-in".
- Migrations can be applied from this machine through the Supabase Management API with the CLI's login token (project `zfkfzttxgnbpgxvaxwxu`, shared with save-the-big-frog; this game's tables use the `levelup_` prefix).

## Sign-in try

- One question: can a player with today's phone app on a Seeker sign in once a month? Page `/sign-in-test`, reached by five quick taps on the version text of the start page (`VersionText`); nothing links to it. The game itself uses the same pass, see "Sign-in" below.
- Code: `src/lib/sign-in/*` (`flow.ts` + `messages.ts` + `transaction.ts` page side; `service.ts`, `chain.ts`, `tokens.ts`, `http.ts` server side), routes `/api/sign-in/{start,finish,session}`, `useSignInTry`, `SignInTry`. No table.
- `SIGN_IN_SECRET` (server only, 32+ characters) signs the number and the pass. Missing or short: "not set up yet". A new value ends all passes.
- Two ways: wallets with `signMessage` sign a text; the phone app sends 1 lamport from the wallet to itself with memo `levelup:signin:<number>`, and the server finds it on Solana (by signature, or by memo when the app stays silent).
- The memo is public. The page makes a secret, sends only its hash first, and gives the secret with the last request; never give a pass without checking it. `checkSignInTx` refuses every instruction except fee settings, the self-transfer and the memo.
- The pass is the cookie `__Host-levelup_pass` (HttpOnly, Secure, Lax, 30 days) with wallet and end date. Signing out only removes the cookie; `passes_from` (below) ends all passes of a wallet.

## Sign-in (the 15 routes that save)

- Every route that saves for a wallet calls `walletFor(req, body.walletAddress, "<route>")` (`src/lib/sign-in/gate.ts`) before its service and returns `refused` when it is there. A new saving route needs an entry in `STEP_OF` (`steps.ts`), a row in `gate.test.ts`, and `savingFetch` on the page.
- The switch is the table `levelup_sign_in_switch`, one row per step (`gems`, `agents`, `squad`, `daily`, `fights`): `count` (believes the request, only counts), `protect` (a wallet that signed in once needs its pass; a pass for another wallet is refused), `only` (no pass, no saving). Read at most every 20 s; unreadable = last known, else `count`. Trouble in the gate never keeps a player out.
- Never refused, only counted: `battle/turn` (a running fight may end) and a summon with a payment signature.
- Apply `020_sign_in.sql` (additive, before or after deploying; without it every step is at `count` and nothing is counted). Tables: `levelup_sign_in_wallets` (signed in once, `passes_from`), `levelup_sign_in_switch`, `levelup_sign_in_counts` (one row per UTC day and route, written after the answer through `levelup_sign_in_count`).
- Page: `savingFetch(wallet, url, init, ask)` (`src/lib/sign-in/ask.ts`) asks first when needed, then the request goes on by itself. Leave `ask` out for things that run by themselves, running fights and payments already made. `SignInHost` (layout) loads `SignInSheet` only when a question opens. "Not now" is kept for the player's day. `SignInAccount` is the card on Home.
- Cherry: its frame gets no cookie from us. `/api/cherry/session` turns the verified launch token into the same kind of pass for 12 hours; the page keeps it in memory and sends it as `x-levelup-pass`. It is not noted as a sign-in, so it never makes "protect" stricter for that wallet.
- In tests, `src/test/setup.ts` takes the question away; tests of the question use `vi.unmock("@/lib/sign-in/ask")`.
