import { lineTotalPaise, toPaise } from '../domain/money';
import type { BillLine, CatalogItem, Sale, Unit } from '../domain/types';

/**
 * Builds one catalog item with prices in paise.
 * @param id Stable id.
 * @param name Display name.
 * @param aliases Spoken variants, Roman and Devanagari.
 * @param unit Selling unit.
 * @param priceRupees Price per unit in rupees.
 * @param stock Opening stock.
 * @returns Catalog item.
 */
function makeItem(
  id: string,
  name: string,
  aliases: string[],
  unit: Unit,
  priceRupees: number,
  stock: number,
): CatalogItem {
  return { id, name, aliases, unit, pricePaise: toPaise(priceRupees), stock };
}

/**
 * Builds a historical bill line for the seeded sales.
 * @param id Line id.
 * @param item Catalog item.
 * @param qty Quantity sold.
 * @returns Bill line with a rounded total.
 */
function makeSaleLine(id: string, item: CatalogItem, qty: number): BillLine {
  return {
    id,
    itemId: item.id,
    name: item.name,
    qty,
    unit: item.unit,
    unitPricePaise: item.pricePaise,
    totalPaise: lineTotalPaise(item.pricePaise, qty),
    status: 'accepted',
    changed: false,
  };
}

/**
 * Timestamp for a seeded sale earlier today.
 * @param hours Hour of day in local time.
 * @param minutes Minute of hour.
 * @returns ISO timestamp.
 */
function todayAt(hours: number, minutes: number): string {
  const date = new Date();
  date.setHours(hours, minutes, 0, 0);
  return date.toISOString();
}

/**
 * The shop's opening catalog: prices, stock and spoken aliases from the pilot store.
 * @returns Fresh array of catalog items.
 */
export function seedCatalog(): CatalogItem[] {
  return [
    makeItem('aloo', 'Aloo', ['aaloo', 'alu', 'potato', 'आलू'], 'kg', 30, 50),
    makeItem('pyaaz', 'Pyaaz', ['pyaz', 'pyaaj', 'onion', 'प्याज'], 'kg', 40, 40),
    makeItem('tamatar', 'Tamatar', ['tomato', 'tamater', 'टमाटर'], 'kg', 50, 30),
    makeItem('doodh', 'Doodh', ['dudh', 'milk', 'दूध'], 'L', 60, 20),
    makeItem('dahi', 'Dahi', ['curd', 'yogurt', 'दही'], 'kg', 70, 15),
    makeItem('chawal', 'Chawal', ['chaval', 'rice', 'चावल'], 'kg', 80, 60),
    makeItem('atta', 'Atta', ['aata', 'flour', 'आटा'], 'pkt', 240, 25),
    makeItem('tel', 'Tel', ['oil', 'तेल'], 'bottle', 150, 20),
    makeItem('cheeni', 'Cheeni', ['chini', 'sugar', 'चीनी'], 'kg', 45, 40),
    makeItem('chai-patti', 'Chai Patti', ['chai patti', 'tea', 'चाय पत्ती'], 'pkt', 120, 25),
    makeItem('maggi', 'Maggi', ['noodles', 'मैगी'], 'pkt', 14, 100),
    makeItem('biscuit', 'Biscuit', ['biscuits', 'बिस्किट'], 'pkt', 10, 80),
  ];
}

/**
 * Three completed sales today worth 1,300 rupees, used to seed the ledger.
 * @returns Fresh array of sales, all stamped today.
 */
export function seedSales(): Sale[] {
  const catalog = seedCatalog();
  const find = (id: string): CatalogItem => {
    const item = catalog.find((entry) => entry.id === id);
    if (!item) {
      throw new Error(`Seed item missing: ${id}`);
    }
    return item;
  };
  const first: BillLine[] = [
    makeSaleLine('seed-1-a', find('aloo'), 4),
    makeSaleLine('seed-1-b', find('doodh'), 5),
    makeSaleLine('seed-1-c', find('biscuit'), 10),
  ];
  const second: BillLine[] = [
    makeSaleLine('seed-2-a', find('chawal'), 5),
    makeSaleLine('seed-2-b', find('dahi'), 2),
    makeSaleLine('seed-2-c', find('maggi'), 5),
    makeSaleLine('seed-2-d', find('cheeni'), 2),
  ];
  const third: BillLine[] = [makeSaleLine('seed-3-a', find('biscuit'), 8)];
  const total = (lines: BillLine[]): number =>
    lines.reduce((sum, line) => sum + line.totalPaise, 0);
  return [
    {
      receiptId: 'VV-SEED-001',
      timestamp: todayAt(9, 30),
      lines: first,
      totalPaise: total(first),
      paymentMode: 'CASH',
    },
    {
      receiptId: 'VV-SEED-002',
      timestamp: todayAt(11, 15),
      lines: second,
      totalPaise: total(second),
      paymentMode: 'UPI',
    },
    {
      receiptId: 'VV-SEED-003',
      timestamp: todayAt(13, 40),
      lines: third,
      totalPaise: total(third),
      paymentMode: 'CASH',
    },
  ];
}
