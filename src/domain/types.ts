/** Measurement units used by the catalog and by spoken quantities. */
export type Unit = 'kg' | 'L' | 'pkt' | 'bottle';

/** How sure the matcher is about a spoken item name. */
export type MatchStatus = 'accepted' | 'needs_confirmation' | 'unknown';

/** Settlement mode for a finished bill. */
export type PaymentMode = 'UPI' | 'CASH';

/** Voice flow state machine states. */
export type VoiceState = 'Idle' | 'Listening' | 'Processing' | 'Confirming';

/** What the shopkeeper is trying to do with one utterance. */
export type Intent =
  | 'add_items'
  | 'set_quantity'
  | 'remove_item'
  | 'add_stock'
  | 'query_stock'
  | 'finalize'
  | 'clear_all'
  | 'unknown';

/** A sellable item with its stock and price in paise. */
export interface CatalogItem {
  id: string;
  name: string;
  aliases: string[];
  unit: Unit;
  pricePaise: number;
  stock: number;
}

/** One parsed bill line, with the raw words kept for the transcript strip. */
export interface ParsedLine {
  raw: string;
  itemId: string | null;
  name: string;
  qty: number;
  unit: Unit;
  unitPricePaise: number | null;
  score: number;
  status: MatchStatus;
}

/** One parsed stock receipt line. */
export interface ParsedStockUpdate {
  raw: string;
  itemId: string | null;
  name: string;
  qty: number;
  unit: Unit;
  score: number;
  status: MatchStatus;
}

/** A single verb-ish instruction extracted from a clause. */
export type ParsedAction =
  | { kind: 'add'; line: ParsedLine }
  | { kind: 'set_quantity'; line: ParsedLine }
  | { kind: 'remove_item'; itemId: string | null; name: string; score: number; status: MatchStatus }
  | { kind: 'add_stock'; update: ParsedStockUpdate }
  | {
      kind: 'query_stock';
      itemId: string | null;
      name: string;
      score: number;
      status: MatchStatus;
    }
  | { kind: 'finalize' }
  | { kind: 'clear_all' }
  | { kind: 'unknown'; raw: string; suggestions: string[] };

/** Full parse result for one spoken sentence. */
export interface ParsedUtterance {
  raw: string;
  intent: Intent;
  actions: ParsedAction[];
  paymentMode: PaymentMode | null;
  suggestions: string[];
}

/** One committed line in the running bill. */
export interface BillLine {
  id: string;
  itemId: string;
  name: string;
  qty: number;
  unit: Unit;
  unitPricePaise: number;
  totalPaise: number;
  status: MatchStatus;
  changed: boolean;
}

/** A saved sale in today's ledger. */
export interface Sale {
  receiptId: string;
  timestamp: string;
  lines: BillLine[];
  totalPaise: number;
  paymentMode: PaymentMode;
}

/** An open question the app is waiting on from the shopkeeper. */
export interface PendingChoice {
  kind: 'choose_item' | 'confirm_clear' | 'choose_remove' | 'choose_payment';
  raw: string;
  qty: number;
  unit: Unit;
  source: 'bill' | 'stock';
  lineId: string | null;
}
