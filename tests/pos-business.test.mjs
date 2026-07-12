import assert from "node:assert/strict";
import test from "node:test";
import { completeSale, seedProducts, totals } from "../lib/pos.ts";

test("calculates discount before 7% tax", () => {
  const cart = [{ ...seedProducts[0], qty: 2 }];
  assert.deepEqual(totals(cart, 30), { subtotal: 130, discount: 30, tax: 7, total: 107 });
});

test("caps discount at subtotal", () => {
  const cart = [{ ...seedProducts[4], qty: 1 }];
  assert.deepEqual(totals(cart, 100), { subtotal: 15, discount: 15, tax: 0, total: 0 });
});

test("completes a sale and deducts stock without mutating source", () => {
  const products = seedProducts.map((product) => ({ ...product }));
  const cart = [{ ...products[0], qty: 2 }];
  const result = completeSale(products, cart, "เงินสด", "Tester", 10, "test");
  assert.equal(result.products[0].stock, products[0].stock - 2);
  assert.equal(products[0].stock, seedProducts[0].stock);
  assert.equal(result.sale.discount, 10);
  assert.equal(result.sale.note, "test");
});

test("rejects checkout when stock is insufficient", () => {
  const product = { ...seedProducts[0], stock: 1 };
  assert.throws(() => completeSale([product], [{ ...product, qty: 2 }], "QR", "Tester"), /สต๊อก/);
});
