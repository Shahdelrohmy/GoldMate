# W4: TL backend notes (branch `backendweek4`)

## Done
| Task | Endpoints / change |
|---|---|
| T1, T7 | B2 week 3 and the mobile admin-block fix merged; contract 1.8.0 |
| T2 (F-20) | `POST /shops/me/invoices`, optional `product_id` |
| T3 (F-10) | `POST /vault/redeem-qr` (SQL function `redeem_invoice`) |
| R1 (F-23) | table `shop_reviews`, rating and marketplace settings |
| T9 | `GET/POST/DELETE /shops/me/offers` |
| T4 | security migration |

## For B2
- Effective premium (B7): use `isOfferRunning(offer, basePremium, now)` from `services/api/src/domain/offers.ts`.
  Read the offer with `createOffersRepo(...).find(shopId)`.
- Approved-shop check: `requireApprovedShop` in `services/api/src/services/approvedShop.ts`, after `requireRole('shop')`.
- New migrations write `private.is_admin()`, not `public.is_admin()`.

## Still to do on the real Supabase project
1. Apply the migrations `20261217000000` to `20261217000400`, in that order. The API of this branch needs them.
2. Run the security advisors again. Leaked password protection is a dashboard setting (Auth), not a migration.
3. F-10, two scans at the same moment (PGlite cannot prove it). Issue one invoice, then run:

```bash
for i in 1 2; do
  curl -s -w ' %{http_code}\n' -X POST "$API/vault/redeem-qr" \
    -H "Authorization: Bearer $CUSTOMER_TOKEN" -H 'Content-Type: application/json' \
    -d "{\"token\":\"$QR_TOKEN\"}" &
done; wait
```
Expected: one `201` and one `409 token_used`.

## Quick check of everything above
Fill the `CHECK_*` accounts in `services/api/.env`, run `npm run dev`, then in a second terminal `npm run check:w4`.
It also covers step 3 (two scans at once).

## Waiting on others
- T8 (marketplace security tests) needs the `/marketplace` endpoints (M-B1, B2).
