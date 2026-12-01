'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');

const invoice = require('../lib/invoice');
const pricing = require('../lib/pricing');
const reports = require('../lib/reports');

function orderFixture() {
  // Mirrors the line shape created by routes/orders.js: HSN is stored, but
  // gstRate is not. All data stays in memory; no store module is involved.
  const items = [{
    id: 1,
    sku: 'GRN-001',
    name: 'Rice',
    hsn: '1006',
    price: 640,
    qty: 1
  }];
  const billed = pricing.computeTotals(items, 'SAVE10');

  return {
    id: 1001,
    date: '01/12/2026',
    customer: 'In-memory customer',
    paymentMode: 'cash',
    status: 'completed',
    items,
    coupon: 'SAVE10',
    subtotal: billed.subtotal,
    discount: billed.discount,
    tax: billed.tax,
    total: billed.total
  };
}

test('invoice reproduces the amounts and GST breakdown stored when the order was billed', () => {
  const order = orderFixture();
  const figures = invoice.computeInvoiceFigures(order);

  assert.equal(figures.subtotal, order.subtotal);
  assert.equal(figures.discount, order.discount);
  assert.equal(figures.tax, order.tax);
  assert.equal(figures.cgst, 14.4);
  assert.equal(figures.sgst, 14.4);
  assert.equal(figures.total, order.total);
});

test('CURRENT BEHAVIOUR: order pricing uses HSN GST and discounts before tax', () => {
  const order = orderFixture();
  const billed = pricing.computeTotals(order.items, order.coupon);

  assert.equal(billed.subtotal, 640);
  assert.equal(billed.discount, 64);
  assert.equal(billed.tax, 28.8);
  assert.equal(billed.cgst, 14.4);
  assert.equal(billed.sgst, 14.4);
  assert.equal(billed.total, 604.8);
  assert.equal(billed.lines[0].gstPercent, 5);
});

test('invoice line GST uses the billed HSN slab and post-discount taxable value', () => {
  const figures = invoice.computeInvoiceFigures(orderFixture());

  assert.equal(figures.rows[0].line, 640);
  assert.equal(figures.rows[0].gstPercent, 5);
  assert.equal(figures.rows[0].lineTax, 28.8);
});

test('GST reconciliation matches the billed order figures', () => {
  const order = orderFixture();
  const result = reports.getGstReconciliation({ orders: [order] });

  assert.equal(result.totalChecked, 1);
  assert.equal(result.mismatchCount, 0);
  assert.equal(result.totalDelta, 0);
  assert.equal(result.rows[0].ledgerTax, 28.8);
  assert.equal(result.rows[0].invoiceTax, 28.8);
  assert.equal(result.rows[0].ledgerTotal, 604.8);
  assert.equal(result.rows[0].invoiceTotal, 604.8);
  assert.equal(result.rows[0].delta, 0);
  assert.equal(result.rows[0].matched, true);
});
