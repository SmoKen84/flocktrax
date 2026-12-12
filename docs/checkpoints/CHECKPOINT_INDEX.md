# FlockTrax production checkpoint index

Recovery and handoff checkpoints for the production FlockTrax application. Start with the latest entry, then inspect current repository state before editing. This index is separate from the historical Adalo checkpoint index under `C:\dev\gpc_engine\adalo\Project_Checkpoints`.

## Latest checkpoint

| Date | Checkpoint | State | Resume point |
| --- | --- | --- | --- |
| 2026-12-10 | [Dashboard arrivals and upcoming placements](2026-12-10-dashboard-arrivals.md) | Dashboard fixes deployed READY on flocktrax.com; application commit `c3867e1`; W1 arrival recorded for December 9 | Production dashboard needs its own sign-in for authenticated review. No deployment pending. |
| 2026-10-25 | [Landing page and production handoff](2026-10-25-landing-page-handoff.md) | Approved landing page and green ownership footer are live on flocktrax.com; deployed application commit `350dfdb` | Read the checkpoint, verify Git status, and continue with Ken’s next request. No deployment is pending. |

Source checkout: `D:\dev\FlockTrax-Production-Release` on branch `release/admin-2.6.0` (moved from C: after workstation recovery).

Deployment checkout: `D:\dev\FlockTrax-Vacancy-Release`; deploy from its `web-admin` directory only after validating the intended change.

## Hosted demo release log

Carry shared production bug fixes to the hosted demo as part of the release. If a fix is deferred, record its production commit, database migration if any, and demo status here. When it ships, record the demo commit and verified deployment. Use the `demo-hosted` branch, the `flocktrax-demo` Vercel project, and the separate demo Supabase project `srkgobayrzidytmvoago`.

| Production date | Fix | Production commit | Production migration | Hosted demo |
| --- | --- | --- | --- | --- |
| 2026-12-11 | Save failure dialog and flock number validation | `1526735` | None | Live on 2026-12-11, demo commit `177f688` |
| 2026-12-11 | Livehaul Last Catch and next-day barn availability | `0806a6f` | `20261212014952_livehaul_last_catch.sql` | Live on 2026-12-11, demo commit `78e7dd5`, migration `20261212015423_livehaul_last_catch.sql` |
| 2026-12-11 | Last Catch beside Date and Sequence on the Livehaul forms | `8188860` | None | Live on 2026-12-11, demo commit `4ea32c5` and [verified deployment](https://vercel.com/flock-trax/flocktrax-demo/4z2v7rjg5z9z5YwK3Y31aRPsNBCm) |

The save-dialog and Last Catch fixes were verified on the [initial December 11 hosted demo deployment](https://vercel.com/flock-trax/flocktrax-demo/12mnaTe2mctx7kDfvaqYxK29bRdS) from demo branch head `8ce2c30`. Verification covered Vercel readiness, login and route redirects, and the Last Catch schema in the demo database.

For new checkpoints, add a dated file and update this table with its status and concrete resume point. Keep previous checkpoint files for history. Record deployed application commits separately from documentation-only checkpoint commits.
