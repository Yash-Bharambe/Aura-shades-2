import assert from "node:assert/strict";

// Mirror exact integer-paise algorithm from src/lib/checkout/money.ts
function roundHalfUp(numerator, denominator) {
  return Math.floor((numerator + Math.floor(denominator / 2)) / denominator);
}

const lineGross = 99900 * 2; // 199800 paise (2 x ₹999)
const promo = 10000; // ₹100.00
const afterPromo = lineGross - promo; // 189800
const prepaid = Math.floor((afterPromo * 5 + 50) / 100); // 9490 (₹94.90)
const lineTotal = lineGross - promo - prepaid; // 180310 (₹1,803.10)

const subtotalExGst = roundHalfUp(lineGross * 100, 118); // 169322 (₹1,693.22)
const lineTaxable = roundHalfUp(lineTotal * 100, 118); // 152805 (₹1,528.05)
const taxAmount = lineTotal - lineTaxable; // 27505 (₹275.05)
const discountExGst = subtotalExGst - lineTaxable; // 16517 (₹165.17)
const cgst = roundHalfUp(taxAmount, 2); // 13753 (₹137.53)
const sgst = taxAmount - cgst; // 13752 (₹137.52)
const shipping = 6000; // ₹60.00
const total = subtotalExGst - discountExGst + shipping + taxAmount; // 186310 (₹1,863.10)

assert.equal(lineTotal, 180310, "line_total should be 1803.10");
assert.equal(subtotalExGst, 169322, "subtotal_amount should be 1693.22");
assert.equal(discountExGst, 16517, "discount_amount should be 165.17");
assert.equal(taxAmount, 27505, "tax_amount should be 275.05");
assert.equal(cgst, 13753, "cgst_amount should be 137.53");
assert.equal(sgst, 13752, "sgst_amount should be 137.52");
assert.equal(total, 186310, "total_amount should be 1863.10");

console.log("SRS FR-CHECKOUT-03 worked example PASSED: ₹1,863.10 (CGST ₹137.53 + SGST ₹137.52)");
