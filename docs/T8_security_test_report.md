# T8: Marketplace Security Test Report

- **Features:** F-23 (Reviews), F-24 (Marketplace / Directory)
- **Branch:** `B2-week4` (base `backendweek4`), PR #45
- **Date:** 17 Dec 2026
- **Author:** Backend 2

## 1. Scope

T8 checks that the marketplace and review endpoints expose only what they should:

1. Tenant isolation.
2. Only approved shops appear in marketplace queries.
3. Only public shop fields are returned.
4. The ratings query never reads `user_id` or review comments.
5. Review routes reject shops that are not approved.
6. Invoice creation rejects pending or suspended shops.

## 2. Coverage

| # | Check | Evidence | Test type |
|---|---|---|---|
| 1 | Tenant isolation | Existing tests for invoices, premium, offers, products, reviews and RLS | Unit / fake repo |
| 2 | Approved shops only | `tests/marketplace.db.test.ts`: `approvedShops` and `findApprovedShop` filter `status = approved` | Unit / fake repo |
| 3 | Public fields only | `tests/marketplace.db.test.ts`: `approvedShops` selects public columns only | Unit / fake repo |
| 4 | Ratings read no user data | `tests/marketplace.db.test.ts`: `ratings` selects only `id, tenant_id, rating`, filtered to requested shop IDs | Unit / fake repo |
| 5 | Review routes reject non-approved shops | `tests/reviews.http.test.ts`: pending shop gets 404 on review routes, even if fake repo says invoice was redeemed. No review row is written | HTTP / fake repo |
| 6 | Invoice creation rejects pending/suspended shops | Existing `invoices.test.ts` coverage | HTTP / fake repo |

New in commit `2012e74`: `tests/marketplace.db.test.ts` (3 tests) and one new test in `tests/reviews.http.test.ts`. No `src` files were changed.

## 3. Results

- `tests/marketplace.db.test.ts`: 3/3 passed.
- `tests/reviews.http.test.ts`: 30/30 passed.
- `npm run typecheck`: passed.
- Full suite: 50 files, 779/779 tests passed.

## 4. Test against the real Supabase database

Only one test ran against a real database: the F-10 race test.

- Ten concurrent calls to the RPC `redeem_invoice` returned `ok: 1` and `used: 9`, with one record ID. Result: PASS.
- It ran against the database labelled `main / PRODUCTION`, using test data only.
- Cleanup was confirmed: 1 record and 1 invoice deleted. The temporary script was removed.
- **Limit:** it called the database RPC directly, not the HTTP endpoint.

## 5. Limits of this report

- The 779 tests use fake repositories. They prove the code builds the right queries and filters. They do not prove how the real database or RLS behaves.
- There is no test against the real Supabase database for the marketplace queries themselves.
- There is no HTTP-level test against the real database for `redeem_invoice`.

## 6. Open items

1. **Leaked Password Protection is disabled.** Supabase Security Advisor showed 0 errors, 0 info and 1 warning. The project is on the Free plan, and the feature needs Pro or above. It is accepted as a temporary risk, to be revisited before any real launch. The Team Lead's approval was given verbally; there is no written proof in the repo. No Auth settings and no minimum password length were changed.
2. **`popular` sort.** `docs/marketplace.md` says "Confirmed by TL". This rests on verbal confirmation, with no written proof in the repo.
3. **PR #45** is waiting for the Team Lead's review (`/contracts/` is owned by TL in CODEOWNERS). The PR description lists 4 commits, but the PR contains 10.
