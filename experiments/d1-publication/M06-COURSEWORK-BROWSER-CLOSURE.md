# M06 Coursework: measured browser evidence through isolated D1

**Technical case complete locally; canonical M06 not accepted.**
No release, Cloudflare Preview, real permission grant, Production change or
untrusted data import was made. This record is performer evidence only.

## Actual Coursework observations

One new Chromium 141 local profile, synthetic account, loopback origin
restricted to the AM process started for this test. All requests to other
origins were refused by the test. The browser opened the actual Coursework
Workbench route, showed an empty collection, imported the existing 793-byte
fixture, exported it, changed the first fake note, saved and reloaded to
check the change, then restored the original. It exported the restored data
immediately and again after a reload. No browser page errors.

The local process used checkout `e8af13953b8f19d0a58aa2baef7a8a1088cf7555`.
All six files under `app/apps/coursework-workbench` and the auth module,
layout and lockfile have the same Git blob hashes as AM draft
`cfad83d88767cbca19582e4544ad46fa8ee68452`. The latter changes other files; this
is scoped provenance for the Coursework route, not a full build test of
cfad83d8. The provider below used the exact cfad83d8 proof module.

| Browser export | Bytes | Records | SHA-256 prefix |
| --- | ---: | ---: | --- |
| Source backup | 793 | 2 | 452fe8ae |
| Deliberately changed target, confirmed after reload | 792 | 2 | 9c8a65b6 |
| Immediately after restoring the source | 793 | 2 | 452fe8ae |
| After second reload | 793 | 2 | 452fe8ae |

Full digests and timestamp are in [M06-coursework-browser-receipt.json](./M06-coursework-browser-receipt.json).
All three equal rows were byte-for-byte identical. The differing baseline
proves an import was needed; a readback of an unchanged store was not used.

## Integration checked, using those actual exported bytes

Recomputed the hash of each export. The existing collector produced the
digest-only artifact from those files; a disposable local key signed the
receipt envelope. The exact AM proof module provided the proof to the Hub
reader. On one isolated Workerd D1 record, the Hub rejected the wrong
proof without reserving any address, assigned address 1,000,000 on valid
dispatch, rejected stale and duplicate mutations, then verified receive and
return against the captured recovery artifact. Start stayed locked with an
incomplete chain and re-locked once the trial proof expired; the three
receipts remained stored for audit. The original AM fixture record was
unchanged. This was an integrated local test, not a real signed BP-11
identity or a Production permission.

## Close without repeating local QA

Retain this evidence. To mark M06 accepted under the current process, verify
the actual authorized Coursework issuer/recipient and one existing
WorkPackage using an authorized operating route, then retain real dispatch,
receive, return and Hub readback on that one case. Do not copy fixture IDs,
signature, address, or local results into the canonical record. If no
authorized runtime is available, mark M06 pending; do not make a local test
substitute for acceptance and do not open Cloudflare Preview automatically.
