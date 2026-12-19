# Wallbatch

Wallbatch is an **offline multi-room paint calculator**. Measure four walls per room, subtract doors and windows using a drawn wall elevation, then get the least-cost combination of whole paint tins for each color and finish. The result is a shopping CSV, not just a number of liters.

![Wallbatch demo: two measured rooms, four wall elevations, and a 17-liter, $199 shopping mix](docs/demo.webp)

**Example:** The Library and Studio share Juniper matte, except for the Studio’s Limestone accent wall. With two coats, a 10 m²/L label rate and 10% reserve, the Juniper walls need 14.3253 L and the Limestone wall needs 1.9085 L. The optimum for the entered prices is one 10 L tin and one 5 L tin of Juniper, plus two 1 L tins of Limestone: **17 L across two colors for $199**. The rooms have **73.79 m²** of net paintable wall. Prices and rates in the example are illustrative.

## Quick start

1. [Download Wallbatch.html](https://github.com/hailrakedofa/wallbatch/raw/refs/heads/main/dist/Wallbatch.html) and open the saved file in a recent browser. If GitHub displays the source, use **Download raw file**. No account, installation or connection is required to use the app.
2. In **Paint & tins**, create one batch per color and finish. Copy the manufacturer’s spread rate for **one coat**, enter the number of coats and reserve, and add available tin sizes and unit prices.
3. Under **Rooms**, enter each rectangular room’s dimensions and default paint batch. Add the positions and sizes of doors or windows. For an accent wall, open **Wall-specific batches** and choose a different batch for that wall. Room wall labels are for orientation in the tool; they do not imply compass alignment.
4. Check the elevations and the shopping plan, then **Export CSV**. **Save plan** downloads an editable JSON file; **Open plan** restores it. Save before leaving the page.

[Studio mobile example](docs/studio-mobile.webp) · [Edit stock and coverage](docs/paint-stock.webp)

## How the estimate works

- **Area:** For each wall, subtract the *union* of openings, so overlaps and duplicates do not double-discount paint. Dimensions must fit the wall. Invalid geometry blocks the affected paint batch and the whole shopping export rather than silently dropping that wall.
- **Use:** Net area × coats ÷ per-coat spread rate × (1 + reserve). The amount needed is rounded up to the next milliliter for basket calculation. Display in US gallons is rounded for readability; editable plans retain metric quantities and the CSV always uses liters and square meters.
- **Basket:** The search is exact for your entered sizes and prices stored in whole milliliters and cents. It minimizes price; for ties it chooses the least surplus, then the fewest tins. Each tin is assumed available in unlimited quantity. Changing the currency label never converts prices. No supplier API, retailer prices, or uploads are used.
- **Scope:** Four rectangular walls of constant height per room; no ceilings, trim, gables, or curves. Up to 12 rooms, 20 openings per room, 10 paint batches, and eight sizes per batch. Whole-tin search is limited to 300 L needed per batch, with tin sizes 0.05–50 L. Estimate primer as a separate plan if needed; the app does not account for texture, spillage, application technique or retailer tinting rules. Always check the label and the actual wall.

## Development

```sh
npm ci
npm run build
npm test
npx playwright install chromium
npm run test:browser
```

The built HTML has no runtime dependencies. Node tests include independent rectangle-union and basket-search oracles. Browser tests load the finished file with networking disabled and validate downloads, imported plans, geometry errors, responsive layouts and keyboard-accessible controls. Tested in Chromium; Safari, Firefox, and physical mobile devices were not tested.

A short line if you want to share it: **Wallbatch turns room measurements into a paint-tin shopping list, entirely offline.**

Useful search phrases: *multi-room paint calculator*, *paint calculator subtract doors and windows*, *cheapest paint tin combination*.

[MIT license](LICENSE).
