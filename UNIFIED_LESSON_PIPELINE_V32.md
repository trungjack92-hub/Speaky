# Speaky Unified Lesson Pipeline V3.2

Apply on V3.1. No database schema change, no new environment variables, no
change to ads, community, CP, existing content, or publication permissions.

New saved YouTube/Omny lessons: independent full-caption vocabulary coverage
is mandatory, even if the first pass reported exhaustion. Run missing topic
grouping, long-unit review, vocabulary coverage, and comparison repair in
order; each stage commits only validated changes with existing backups.
Require a full set of checked caption IDs to certify coverage; counts are
guidance, not forced quotas. Up to two grouping/chunk/comparison passes and
three coverage passes, only while valid progress is made. No new art until
all vocabulary checks are satisfied. Use the existing V6.4 visual QA engine;
one additional pass only when explicit rejection is the sole unresolved
image failure (no provider failure); approved art is reused/skipped.

Both accounts use owner-scoped storage and usage logging. GET requests merely
read state; no AI on lesson reopen. Existing V3.1 records aren't retroactively
flagged. Old lessons remain eligible for manual upgrade. Incomplete new
lessons retain all accepted data; the UI distinguishes vocabulary in progress,
illustrations in progress, incomplete vocabulary and incomplete visuals.
Provider quota/failure, restart, and queue saturation can still interrupt
jobs; no automatic billable retries on reopening. The data target remains
16; release code is 37. New AI work may cost more than the V3.1 initial pass.
