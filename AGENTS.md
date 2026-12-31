# Boredory — agent notes

For any game-development task, load the `router` skill first (`.agents/skills/router/SKILL.md`) and follow the skill it points to.

- Games live in `src/games/<slug>.ts` (implementation) and `content/games/<slug>.ts` (metadata).
- Shared engine helpers: `src/lib/feel.ts` (trauma shake, hit-stop, flash, haptics), `src/lib/particles.ts`, `src/lib/audio.ts`.
- `npm run build` regenerates registries/pages/OG images, builds and runs `scripts/verify.ts`.
- `node scripts/qa.mjs [slug...]` runs the automated browser QA (all games when given no slug).
