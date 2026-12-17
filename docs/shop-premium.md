# Shop premium and price board (F-19)

The shop premium is the shop's own margin. It is added on top of the market gram price (which already includes the local market premium). The Spread is not used here.

All money is in integer piasters (100 piasters = 1 EGP). Rounding: whole piasters, half up.

## Gram price on the price board

| type | value means | shop gram price |
|---|---|---|
| `per_gram` | piasters per gram, same for every karat | market + value |
| `percent` | percentage, up to 2 decimals | market x (1 + value / 100), per karat |
| `per_piece` | piasters per piece | market (the value is added once per piece, not per gram) |

**Effective premium:** the offer value while the offer is running (`isOfferRunning`), otherwise the base value. The price board returns the effective premium.

## Hand-checked examples (illustrative numbers)

Market: 24K = 600000, 21K = 525000, 18K = 450000.

| premium | 24K | 21K | 18K |
|---|---|---|---|
| per_gram 5000 | 605000 | 530000 | 455000 |
| percent 2 | 612000 | 535500 | 459000 |
| per_piece 10000 | 600000 | 525000 | 450000 |

Half up: percent 2.5 on 100020 = 100020 x 1.025 = 102520.5, so 102521.

## Catalog product price (F-21)

`gold value = weight x (karat / 24) x market 24K gram price`, rounded half up, then:

| type | product price |
|---|---|
| `per_piece` | gold value + value |
| `per_gram` | gold value + value x real weight (not pure weight) |
| `percent` | gold value x (1 + value / 100) |

The price is computed on every read and never stored. It is `null` without a gold price or a shop premium.

Example: 8 g coin, 21K, market 24K = 600000. Gold value = 8 x 21 / 24 x 600000 = 4200000.
per_piece 10000 = 4210000; per_gram 5000 = 4240000; percent 2 = 4284000.

## Errors

- `400 validation_failed`: wrong type, negative value, more than 2 decimals, or a fraction of a piaster for per_gram / per_piece.
- `403 forbidden`: not an approved shop.
- `409 premium_not_set`: price board before the premium is set.
- `404 price_unavailable`: no gold price yet.
