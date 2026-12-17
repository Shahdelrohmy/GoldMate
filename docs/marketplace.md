# Marketplace (F-24)

Only approved shops, public fields only. Any signed-in user can browse. `lat`/`lng` are optional, sent together and never stored.

## Rules
- **Premium:** the effective premium (running offer, else base). Product and weight prices use the catalog formula in `shop-premium.md`.
- **Distance:** Haversine, km, 1 decimal. `null` without both locations.
- **Comparison:** against the median effective premium of all approved shops of the same premium type, the shop included. Under 3 shops: `not_enough_data`.
- **Labels:** `at` within `label_tolerance_pct` of the median, else `below` / `above`.
- **Strong Deal:** more than `deal_threshold_pct` below the median (needs 3 shops).
- **/deals:** Strong Deals first, then running offers, nearest first.
- **Sorts:** ties go to the nearest, then the name; missing values go last. `lowest_premium` lists only the asked `premium_type`.
- **Rating:** Bayesian weighted average of the shop's review stars (`rating_prior_mean`, `rating_prior_weight`, `low_star_weight`). `null` and `reviews_count` 0 when there are no reviews. Only stars are read, never user ids or comments.
- **Sort `rating`:** higher rating first, unrated last; ties go to the nearest, then the name.
- **Sort `popular`:** more reviews first, then higher rating, then nearest, then the name. Confirmed by TL.

## Example (per_gram premiums 4000, 5000, 6000)
Median 5000, tolerance 5%, deal 10%: 4000 is `below` and a Strong Deal (limit 4500), 5000 is `at`, 6000 is `above`.
