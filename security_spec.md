# Fawlesho (ፋውሌሾ) Security Specification

## 1. Data Invariants

1. **Active Stations (`/stations/{stationId}`)**: Readable by anyone so drivers can browse live Hawassa station availability immediately. Writable exclusively by verified Coordinators/Admins (`isAdmin()`).
2. **Private Driver Profiles (`/users/{userId}`)**: Contains PII (`phone`, `email`). Read and write are strictly scoped to the document owner (`request.auth.uid == userId`) or `isAdmin()`. No blanket `list` is allowed.
3. **Vehicles Subcollection (`/users/{userId}/vehicles/{vehicleId}`)**: Scoped via Master Gate to the owning `userId` (`request.auth.uid == userId`) with `ownerUid == request.auth.uid` enforced on create and immutable on update.
4. **Queue Tickets (`/queueTickets/{ticketId}`)**:
   - Creation requires authenticated verified user, `incoming().driverUid == request.auth.uid`, `incoming().status == 'queued'`, `exists(/stations/$(incoming().stationId))`, and server `request.time` timestamps.
   - Read (`get`/`list`) is strictly scoped to `resource.data.driverUid == request.auth.uid || isAdmin()`.
   - Driver updates are strictly action-based: `check_in` (only allowed from `'queued'` or `'called'`, modifying only `['status', 'checkedInAt', 'updatedAt']`) or `cancel` (only allowed from `'queued'`, `'called'`, or `'checked_in'`, modifying only `['status', 'cancelledAt', 'updatedAt']`).
   - Terminal states (`'completed'`, `'cancelled'`, `'no_show'`) are locked against non-admin updates.
5. **Daily Quotas (`/dailyQuotas/{quotaId}`)**: Enforce 1 refill per driver/plate per EAT day. Drivers can read strictly their own quota records (`resource.data.driverUid == request.auth.uid || isAdmin()`). Only `isAdmin()` (Coordinator) can write or override a daily quota lock.
6. **Refill Logs (`/refillLogs/{logId}`)**: Immutable audit trail of completed refills. Drivers can read strictly their own records (`resource.data.driverUid == request.auth.uid || isAdmin()`). Only `isAdmin()` can create or update.
7. **Admin Roster (`/admins/{userId}`)**: Clients cannot write to `/admins`. A user may read only their own admin marker doc.

## 2. The "Dirty Dozen" Attack Payloads (Must Return `PERMISSION_DENIED`)

1. **Identity Spoofing on Ticket Create**: Authenticated driver A creates `/queueTickets/t1` with `driverUid: "driver-B"`.
2. **State Shortcutting on Ticket Create**: Driver creates `/queueTickets/t2` with `status: "completed"` to bypass queue.
3. **Orphan Station Reference**: Driver creates `/queueTickets/t3` referencing `stationId: "non-existent-station"`.
4. **Shadow Field Injection on Ticket Create**: Driver creates `/queueTickets/t4` with extra field `isPriority: true`.
5. **Quota Tampering (Self-Unlock)**: Driver attempts to update `/dailyQuotas/2026-12-26_AA248192` to set `locked: false` and `usedCount: 0`.
6. **Forged Refill Log**: Driver attempts to create `/refillLogs/log1` directly without Coordinator privilege.
7. **Station Status Hijack**: Driver attempts to update `/stations/total-menaheria` setting `isOpen: false` or `benzineStatus: "out"`.
8. **Cross-User PII Read**: Authenticated driver A attempts `get` on `/users/driver-B`.
9. **Blanket Queue Ticket Scrape**: Authenticated driver A attempts unbounded `list` on `/queueTickets` without `where('driverUid', '==', uid)`.
10. **Terminal State Resurrection**: Driver attempts to update a `'cancelled'` or `'completed'` ticket back to `'queued'`.
11. **Value Poisoning on Check-In**: Driver updates own ticket with `status: "checked_in"` and a 500-char garbage string in `updatedAt` or alters `plateNumber`.
12. **ID Poisoning & Self-Privilege Escalation**: Driver writes `/admins/{uid}` or creates `/queueTickets/` with a 200-char invalid ID containing `$` or spaces.
