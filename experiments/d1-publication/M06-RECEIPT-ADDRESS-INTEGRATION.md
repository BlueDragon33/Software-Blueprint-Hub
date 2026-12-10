# M06: local Preview receipt-to-address composition

The Hub's existing Coursework WorkPackage store stays authoritative. This
Preview-only candidate composes it with the midpoint index. It does not
introduce a public route, independently issue a receipt, save a browser
claim, change identity grants, or require a Cloudflare Preview deployment.

| Step | State |
| --- | --- |
| Missing, wrong, or stale proof | WorkPackage store rejects the append; no address is created. |
| Verified dispatch saved and read back for the same work | Reserve address starting at 1,000,000. Start still locked. |
| Same proof repeated with the current WorkPackage revision | Reuse the same address; no extra receipt or address. |
| Receive and return | Append through the exact existing store; the address is unchanged. |
| Address-index write fails | Already-saved receipt remains valid; status REPAIR_PENDING. Retry only with current version and authorized existing proof. |
| Start | Read the existing verified WorkPackage proof, not the numeric index. Missing or expired proof keeps it locked. |

A local Workerd D1 integration run used the AM #383 producer at
`cfad83d88767cbca19582e4544ad46fa8ee68452`, Hub's real WorkPackage store and
private reader, a disposable fixture key and actors. It verified wrong
proof → zero address rows; valid dispatch → address 1,000,000 and Start
locked; concurrent duplicate receive → only one accepted write;
all three verified test receipts plus valid recovery evidence → the same
single address; expiration → Start locked again. Existing AM fixture data
was unchanged. The issuer, reader, and persisted WorkPackage were exercised
locally; this is not a real departmental grant, browser journey, Cloudflare
deployment, or M06 acceptance.

Run the standalone composition cases with:
`node --test experiments/d1-publication/m06-preview-receipt-address.test.mjs`.
No remote APIs are called by these unit tests.
