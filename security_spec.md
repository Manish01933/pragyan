# ROBOCLASS AI — Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Profile Isolation**: A `studentProfiles/{userId}` document may only be read, created, updated, or deleted by the verified authenticated user whose `request.auth.uid == userId`. No email, phone, or PII fields are exposed to other users.
2. **Identity Integrity**: Every document carrying `userId`, `createdBy`, or `authorId` must strictly equal `request.auth.uid` on creation and remain immutable on update.
3. **Classroom Master Gate**: A `classrooms/{roomId}/messages/{messageId}` document cannot exist unless `/classrooms/{roomId}` exists (`exists(...)`), and its `roomId` field must match the `{roomId}` path wildcard.
4. **Learning History Privacy**: `learningHistory/{entryId}` documents are strictly scoped to `resource.data.userId == request.auth.uid` on both `get` and `list` queries, preventing unauthorized query scraping.
5. **Temporal Integrity**: `createdAt` and `updatedAt` timestamps must match `request.time` on creation, and `createdAt` is immutable on update while `updatedAt == request.time`.
6. **Strict Schema & Bounded Sizes**: All strings have explicit `.size()` min/max bounds, IDs match `^[a-zA-Z0-9_\-]+$`, enums are strictly allowlisted, and unknown shadow keys are rejected via `keys().hasAll(...) && keys().hasOnly(...)` and `affectedKeys().hasOnly(...)`.
7. **Student ID PII Isolation**: `studentRegistrations/{registrationId}` contains sensitive PII (name, parents' names, mobile number, school, city, state, age). Read (`get`/`list`) and delete access is strictly limited to the owning student (`userId == request.auth.uid`) or a verified admin (`email_verified == true` and allowlisted admin email or `/admins/{uid}` document).
8. **Admin Self-Elevation Guard**: `/admins/{adminUid}` cannot be created, updated, or deleted from client SDKs.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Be Denied)
1. **Unauthenticated Profile Read**: Anonymous client calls `get` on `/studentProfiles/alice`.
2. **Cross-User Profile Read**: Authenticated `bob` calls `get` on `/studentProfiles/alice`.
3. **Unverified Email Write**: Authenticated user with `email_verified: false` tries to create `/studentProfiles/bob`.
4. **Identity Spoofing on Profile**: `bob` writes `/studentProfiles/bob` with `userId: "alice"`.
5. **Shadow Field Injection on Profile**: `bob` adds `isAdmin: true` to `/studentProfiles/bob`.
6. **Client Timestamp Forgery**: `bob` creates `/learningHistory/entry1` with a past client timestamp instead of `request.time`.
7. **Immutable Field Mutation**: `bob` updates `/studentProfiles/bob` changing `createdAt` or `userId`.
8. **ID Poisoning**: `bob` writes `/classrooms/${"a".repeat(200)}` or `/classrooms/bad$id!`.
9. **Orphaned Classroom Message**: `bob` creates `/classrooms/nonexistent_room/messages/m1` where parent classroom does not exist.
10. **Mismatched Room Reference**: `bob` creates `/classrooms/room_a/messages/m1` with `roomId: "room_b"`.
11. **Oversized Content DoW Attack**: `bob` writes `/learningHistory/e1` with `teacherSummary` > 2000 characters.
12. **Blanket History List Scrape**: `bob` queries `/learningHistory` without scoping to `userId == bob` (attempting to list `alice`'s records).
13. **Cross-User Student ID PII Read**: Non-admin `bob` attempts `get` on `/studentRegistrations/alice_reg`.
14. **Spoofed Unverified Admin Email**: User with admin email string but `email_verified: false` attempts to `list` all `/studentRegistrations`.
15. **Self-Assigned Admin Record**: `bob` tries to create `/admins/bob` to elevate privileges.
16. **Invalid Student ID Mobile / Age / Immutable Code**: `bob` submits `mobileNo: "abc"` or `age: 150` or attempts to alter `studentIdCode` / `registrationDate` on update.
