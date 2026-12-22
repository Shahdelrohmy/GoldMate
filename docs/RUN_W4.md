# Run GoldMate W4 on your phone and in the Admin (local)

You need: Node 20+, the Expo Go app on the phone, phone and computer on the SAME Wi-Fi, and the private keys from the Team Lead.

## 1. API (terminal 1)
```
cd services/api
cp .env.example .env      # fill SUPABASE_URL and SUPABASE_SECRET_KEY (private, never commit)
npm install
npm run dev               # http://localhost:3000  (check: /health)
```
`ADMIN_WEB_ORIGINS` must contain the Admin address AND `http://localhost:8081` if you open the mobile app in a browser (Expo web). Example: `ADMIN_WEB_ORIGINS=http://localhost:5173,http://localhost:8081`. Restart the API after changing `.env`.

## 2. Admin (terminal 2)
```
cd apps/admin
cp .env.example .env      # VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY; keep VITE_MOCK_SETTINGS=false
npm install
npm run dev               # open http://localhost:5173 and sign in with an admin account
```
Pages: Settings (10 settings), Shops (approve/reject), Price ranges, Gold prices.

## 3. Mobile (terminal 3)
```
cd apps/mobile
cp .env.example .env      # EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_ANON_KEY; keep EXPO_PUBLIC_USE_MOCK=false
npm install
npx expo start            # scan the QR with Expo Go
```
Leave `EXPO_PUBLIC_API_URL` empty: the app finds your computer and uses port 3000. If the phone cannot reach it, set it to `http://<computer-ip>:3000`.

## 4. A path to try (needs 2 accounts: a customer and a shop owner, plus an admin)
1. Shop owner: register the shop (My shop) -> Admin approves it in Shops.
2. Shop owner: set the premium (My shop), add products (Catalog), see Prices tab.
3. Customer: Shops tab (Marketplace), try the 6 sorts, open a shop, leave a review.
4. Shop owner: Invoices tab, issue an invoice (QR shows with a countdown). My shop -> Offers, Reviews (reply).
5. Customer: Vault -> scan the QR (a real phone camera is needed).
6. Shop owner: My shop dashboard shows the sale.

The automatic API check: `cd services/api && npm run check:w4` (TEST accounts only, see `.env.example`).
Demo shops (B3): `cd services/api && npm run seed:shops` adds 6 FAKE approved shops with products, 3 offers and reviews (needs `SEED_DEMO_PASSWORD` in `.env`; development project only). Logins: `demo.shop1..6@goldmate.test` and `demo.customer1..4@goldmate.test` with that password. It does not add price ranges (those must come from real data).
