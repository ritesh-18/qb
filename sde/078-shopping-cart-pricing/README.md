# 078 · Cart and pricing rules engine

**Topic:** LLD, rules engines, money handling, search over combinations · **Asked at:** Flipkart, Amazon, Myntra, Swiggy Instamart, BigBasket, Shopify

Build a shopping cart that computes totals with tax, then a pricing engine that applies promotions (percentage off, buy X get Y, spend-and-save), and finally picks the best allowed combination of promotions and explains what it did. All money is in **paise** (integers). Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 078                  # your code
npm run test:solution -- 078     # the reference solution
```

---

## L1 · Cart totals with tax

```ts
const c = new Cart();
c.add({ sku: 'phone', name: 'Phone', unitPrice: 1_000_000, qty: 1, category: 'electronics', taxRate: 0.18 });
c.add({ sku: 'book', name: 'Book', unitPrice: 49_900, qty: 2 });
c.totals();
// { subtotal: 1_099_800, discount: 0, tax: 180_000, total: 1_279_800, applied: [], rejected: [] }
```

- `CartLine` is `{ sku, name, unitPrice, qty, category?, taxRate? }`. `taxRate` is a fraction (`0.18` = 18% GST), default `0`.
- `add(line)`: adding a SKU that's already in the cart increases its `qty` (one line per SKU, in the order first added).
- `setQty(sku, qty)`: `0` removes the line. Unknown SKU → `Error` containing `not in the cart`.
- `remove(sku): boolean`. `lines()` returns copies.
- Validation (`RangeError`): `unitPrice` must be a non-negative integer, `qty` an integer ≥ 1, `taxRate` between 0 and 1.
- `totals()` returns `priceCart(lines())` (below) with no promotions:
  - `subtotal` = sum of `unitPrice × qty`.
  - `tax` = sum over lines of `Math.round(lineAmount × taxRate)`. Round **per line**.
  - `total` = `subtotal − discount + tax`.

## L2 · Promotions

`priceCart(lines, promotions = []): PriceResult` where `PriceResult` is `{ subtotal, discount, tax, total, applied, rejected }`.

Three kinds of promotion, each with a unique `id`:

| Type | Fields | Discount | Description string |
| --- | --- | --- | --- |
| `'percent'` | `percent` in (0, 100], `category?` | On each matching line (all lines if no category): `Math.floor(lineAmount × percent / 100)` | `` `${percent}% off` `` plus `` ` ${category}` `` if set, e.g. `10% off electronics` |
| `'bxgy'` | `sku`, `buy ≥ 1`, `get ≥ 1` (integers) | `floor(qty / (buy + get)) × get × unitPrice` on that SKU's line | `` `Buy ${buy} get ${get} free on ${sku}` `` |
| `'threshold'` | `minSubtotal ≥ 0`, `amountOff` (integer > 0) | `amountOff` if `subtotal ≥ minSubtotal` | `` `${amountOff} off orders of ${minSubtotal} or more` `` |

Invalid fields → `RangeError`.

How the numbers are worked out:

1. **Line discounts** (`percent`, `bxgy`) are each computed on the **original** line amount, then applied in the order the promotions are listed. A line can't be discounted below 0: a later promotion only gets what's left of the line.
2. **Tax** is computed per line on what's left after line discounts: `Math.round(remaining × taxRate)`.
3. **Threshold** discounts check the original `subtotal`, and come off **after tax**, like a voucher. The total can't go below 0: a threshold only takes what's left.
4. `discount` is the sum of all amounts actually taken. `total = subtotal − lineDiscounts + tax − thresholdDiscounts`.

A promotion is **applicable** if, on its own, it would give a discount above 0 (`percent` and `bxgy`) or its threshold is met. Then:

- `applied`: `{ promoId, amount, description }` for each promotion used, in the order they were given.
- `rejected`: `{ promoId, reason }` for every other promotion, in the order given. `reason` is `'not_applicable'`, or `'not_best'` for an applicable promotion that wasn't used (see L3; in L2 this happens when it would add nothing, for example because a line is already free).

## L3 · Stacking rules and the best combination

Promotions can have two more fields:

- `exclusive?: boolean`: can't be combined with any other promotion.
- `group?: string`: at most one promotion from each group (for example, one bank offer).

`priceCart` must choose, among all **allowed** sets of applicable promotions, the one with the **largest total discount**. Ties go to the set with **fewer** promotions, then to the set whose promotions come **earliest** in the input (compare the sorted input positions one by one). The empty set is always allowed.

- More than 15 promotions, or duplicate ids → `RangeError`.
- The `applied` and `rejected` lists explain the choice, as described in L2.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
