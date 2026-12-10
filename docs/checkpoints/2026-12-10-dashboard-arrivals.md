# Dashboard arrivals and upcoming placements

Deployed December 10, 2026, America/Chicago, at Ken's request.

- Application commit: `c3867e1` (Keep overdue arrivals and upcoming placements visible on dashboard).
- Source: `D:\dev\FlockTrax-Production-Release`, branch `release/admin-2.6.0`.
- Deployment checkout: `D:\dev\FlockTrax-Vacancy-Release`, detached at the application commit.
- Vercel deployment: `dpl_7yWhh6iWhZQv55KQuSB47ZBJEeMw`.
- Deployment URL: https://web-admin-mwc35zdfm-flock-trax.vercel.app
- Production: https://flocktrax.com (also aliased to https://admin.flocktrax.com).
- Vercel state verified READY; optimized production build and type validation passed.

The dashboard previously dropped scheduled placements after their start date, even
when awaiting check-in during the placement window. Pending placements now remain
eligible through that window. Expired historical schedules, canceled, queued,
removed and completed placements remain excluded. The previously hard-coded empty
Next Placements list now contains pending scheduled and awaiting-arrival flocks.

Validation: six regression tests, TypeScript no-emit check, Git diff check, and
Vercel production build passed. The authenticated local live-data dashboard was
verified to show W1 and upcoming W5/S2/W2. Production requires its own sign-in;
no user credentials were copied from the local session.

Before deployment, at Ken's request, the existing mark_chicks_arrived workflow
checked placement 362-W1 into W1, recording arrival date 2026-12-09. Verified
in_barn_growing, active placement/flock, occupied barn, matching active flock,
unchanged counts (5,150 male and 5,150 female), and original placement date.
W5 (364-W5) remains scheduled for 2026-12-16. No migration was made.

Unrelated local state retained: modified supabase/.temp/cli-latest and untracked
tools/. The existing landing page and marketing assets were unchanged by this
release. This checkpoint is documentation after the deployed application commit;
it does not require a new deployment.
