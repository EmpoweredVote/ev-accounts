/**
 * treasuryService — city budget data lookups for the treasury schema.
 *
 * WHY THIS FILE EXISTS:
 * The treasury schema is NOT in the PostgREST exposed schema list
 * (`public, connect, empower, inform, graphql_public, validation_quests`).
 * `supabaseAnon.schema('treasury')` would fail at runtime.
 * ALL treasury reads AND writes must use pool.query() (direct postgres).
 *
 * Purpose: Satisfies CONS-08 — Treasury endpoints served by ev-accounts.
 *
 * All response objects are built from EXPLICIT field whitelists. DB rows are
 * NEVER spread into responses.
 *
 * Bigint note: The pg driver returns bigint columns as JavaScript strings.
 * Always call Number() on: population, fiscal_year, item_count, sort_order, depth.
 * Use `value !== null ? Number(value) : null` for nullable numerics.
 */

import { pool } from './db.js';
// ⚠⚠ The source-chip href rule lives in its own module ON PURPOSE — this file
// imports `db.js`, which imports `env.js`, which `process.exit(1)`s when the
// environment is not configured. Keeping the rule out here is what lets it be
// tested with no database. See treasuryCitation.ts for what it decides and why.
import { dataSourceInfoFor } from './treasuryCitation.js';

// ---------------------------------------------------------------------------
// geo_id resolution — link treasury.municipalities to the TIGER geofence backbone
// ---------------------------------------------------------------------------
// treasury.municipalities.state is a 2-letter code (CA/IN); essentials.geofence_boundaries.state
// is FIPS (06/18). This mirrors the FIPS↔abbr maps in scripts/backfill-district-ocd.ts
// (FIPS_TO_ABBR) and scripts/coverage-init.ts (STATE_FIPS) — keep in sync when a new
// state is onboarded.
export const STATE_ABBR_TO_FIPS: Record<string, string> = {
  al: '01', ak: '02', az: '04', ar: '05', ca: '06', co: '08', ct: '09', de: '10',
  dc: '11', fl: '12', ga: '13', hi: '15', id: '16', il: '17', in: '18', ia: '19',
  ks: '20', ky: '21', la: '22', me: '23', md: '24', ma: '25', mi: '26', mn: '27',
  ms: '28', mo: '29', mt: '30', ne: '31', nv: '32', nh: '33', nj: '34', nm: '35',
  ny: '36', nc: '37', nd: '38', oh: '39', ok: '40', or: '41', pa: '42', ri: '44',
  sc: '45', sd: '46', tn: '47', tx: '48', ut: '49', vt: '50', va: '51', wa: '53',
  wv: '54', wi: '55', wy: '56',
};

// entity_type → TIGER MTFCC layer. ONLY these entity types map to a geofence;
// townships, libraries, special/nonprofit/conservancy districts have no TIGER place
// geometry, so their geo_id legitimately stays NULL.
export const TREASURY_ENTITY_MTFCC: Record<string, string> = {
  city: 'G4110',
  town: 'G4110',
  municipality: 'G4110',
  county: 'G4020',
  school_district: 'G5420',
};

function slugify(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, "") // strip diacritics: accented letters -> ASCII (e.g. "La Cañada" -> "La Canada")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

/**
 * Treasury-side name slug. Kept whole except counties strip a trailing " County".
 * Mirrors coverageService.treasurySlug() so geo_id parity is ≥ the old name-match
 * (e.g. "Culver City" stays "culver_city", not "culver").
 */
export function treasuryNameSlug(name: string, entityType: string): string {
  const cleaned = entityType === 'county' ? name.replace(/ county$/i, '') : name;
  return slugify(cleaned);
}

// Geofence-side: strip the TIGER layer suffix for the row's mtfcc before slugging.
const GEOFENCE_STRIP: Record<string, RegExp> = {
  G4110: / (city|town|village|borough|cdp|municipality)$/i,
  G4020: / county$/i,
  G5420: / school district$/i,
};

/** Geofence-side name slug for a given mtfcc (strips the TIGER suffix). */
export function geofenceNameSlug(name: string, mtfcc: string): string {
  return slugify(name.replace(GEOFENCE_STRIP[mtfcc] ?? /$/, ''));
}

/**
 * Resolve the TIGER geo_id for a treasury municipality by normalized name + state,
 * scoped to the mtfcc for its entity_type. Returns null for unmatched rows
 * (townships/libraries/special/nonprofit, or a genuine name mismatch) and for
 * ambiguous matches (>1 geofence with the same slug — conservative).
 *
 * Used by the budget importers (createCity, importCambridge, importBudgetHierarchy)
 * so new municipalities get a geo_id at insert time and future data pulls stay linked.
 */
export async function resolveTreasuryGeoId(
  name: string,
  state: string,
  entityType: string | null,
): Promise<string | null> {
  const mtfcc = entityType ? TREASURY_ENTITY_MTFCC[entityType] : undefined;
  if (!mtfcc) return null;
  const fips = STATE_ABBR_TO_FIPS[state.toLowerCase()];
  if (!fips) return null;
  const target = treasuryNameSlug(name, entityType!);
  const { rows } = await pool.query<{ geo_id: string; name: string }>(
    `SELECT geo_id, name FROM essentials.geofence_boundaries WHERE state = $1 AND mtfcc = $2`,
    [fips, mtfcc],
  );
  const matches = rows.filter((r) => geofenceNameSlug(r.name, mtfcc) === target);
  return matches.length === 1 ? matches[0].geo_id : null;
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface TreasuryDataset {
  fiscal_year: number;
  dataset_type: string;
  period_label: string | null; // non-null only for sub-annual periods (e.g. the FY1976 Transition Quarter)
  // SCOPE-01: which funds this row's total covers -- 'general_fund' | 'total_governmental' | 'all_funds' | 'unknown'.
  // Exposed HERE, not just on the budget, so the frontend can label scope and hold
  // `unknown` rows out of cross-entity comparison while building the year/dataset
  // picker, without fetching every budget first.
  fund_scope: string;
  // SCOPE-02: accounting basis and reporting entity for this row -- see TreasuryBudget.
  basis?: string | null;
  reporting_entity?: string | null;
  // SCOPE-04: 'published' | 'derived' -- see TreasuryBudget. Exposed on the dataset
  // entry, not only on the budget, so the series pill can say "derived" at FIRST
  // PAINT. A pill that renders unmarked until a budget row loads is exactly the
  // mislabel window SCOPE-04 exists to close.
  derivation?: string | null;
  // AUDIT-GRADE: what independent assurance stands behind the figure -- see
  // TreasuryBudget. On the dataset entry for the same reason as `derivation`: the
  // year/dataset picker must be able to say so at FIRST PAINT.
  audit_grade?: string | null;
}

export interface TreasuryCity {
  id: string;
  name: string;
  state: string;
  entity_type: string | null;
  /**
   * Census FIPS geoid: 5 digits for a county, 7 for a place. NULL where the entity
   * has not been matched to one (special districts, nonprofits, some school districts).
   *
   * 🔴 SERVED SO A CONSUMER CAN JOIN ON A KEY INSTEAD OF ON A NAME. Treasury Tracker
   * resolves a place banner from Essentials' shared library, whose county tier is keyed
   * by exactly this geoid. Without it the only join available is the entity's NAME, and
   * a name join is where this family of bugs lives: Essentials stores Palm Beach County
   * as `palm-beach-fl` and Adams County as `adams-county-ne`, so a slug built from our
   * own name matches one and misses the other, silently, with no error anywhere.
   * `(mtfcc, geo_id)` is the real key elsewhere in this codebase for the same reason.
   *
   * ⚠ It costs ~5 bytes a row on a list the finance page already downloads whole. That
   * was weighed against the alternative, which is every consumer writing its own
   * name-to-slug guess — the thing SLUG_SQL exists to stop.
   */
  geoid: string | null;
  population: number | null;
  population_year: number | null;
  county_id: string | null;
  hero_image_url: string | null;
  created_at: string;
  updated_at: string;
  /** Present in the default (full) mode only. */
  available_datasets?: TreasuryDataset[];
  /**
   * Present ONLY when the caller asked for `?datasets=summary`. The compact
   * alternative to `available_datasets` — see the note on getCities().
   */
  dataset_summary?: { years: number[]; dataset_types: string[] };
}

export interface TreasuryBudget {
  id: string;
  municipality_id: string;
  fiscal_year: number;
  dataset_type: string;
  period_label: string | null; // non-null only for sub-annual periods (e.g. the FY1976 Transition Quarter)
  total_budget: number;
  // SCOPE-01: which funds total_budget covers -- 'general_fund' | 'total_governmental' | 'all_funds' | 'unknown'.
  // Typed as string rather than a union deliberately: SCOPE-02 may add values, and a
  // widened union is a breaking change for consumers that switch exhaustively.
  fund_scope: string;
  // SCOPE-02: accounting basis ('actual' | 'adopted' | 'unknown') and reporting entity
  // ('primary_government' | 'incl_component_units' | 'unknown') for total_budget.
  basis?: string | null;
  reporting_entity?: string | null;
  // SCOPE-04: did a government PUBLISH this figure, or did Treasury Tracker compute
  // it from published components? 'published' | 'derived'. Separate from fund_scope
  // on purpose -- total_governmental holds both MN/Ohio published rows and CA derived
  // ones, so the scope value alone cannot tell a reader which kind they are seeing.
  derivation?: string | null;
  // AUDIT-GRADE: what level of independent assurance stands behind total_budget --
  // 'audited_gaap' | 'audited_ocboa' | 'compiled_from_audited' |
  // 'self_reported_unaudited' | 'unknown'.
  //
  // ⚠⚠ These are NOT a ranked ladder, and a consumer must not render them as one.
  // `audited_ocboa` carries the SAME assurance as `audited_gaap` -- an independent
  // opinion under Government Auditing Standards -- on a measurement basis that is
  // not GAAP. Assurance and comparability are two different things.
  //
  // ⚠ `unknown` means NOBODY HAS LOOKED. It is an honesty marker, never a guess and
  // never a judgement about the government, and it is the MAJORITY value.
  audit_grade?: string | null;
  // ACCOUNTING-BASIS: what measurement basis the figure is ON — 'gaap' |
  // 'modified_cash' | 'cash' | 'unknown'. NOT NULL with an 'unknown' default
  // and a CHECK constraint, so always one of the four.
  //
  // ⚠⚠ ORTHOGONAL TO audit_grade, and the pair is the whole reason both
  // exist. Duvall, WA's figures are AUDITED and NOT GAAP: its auditor issues
  // an unmodified opinion on the BARS regulatory basis and an ADVERSE opinion
  // on U.S. GAAP, in the same report. `audited_gaap` would be a false claim
  // about a document that denies GAAP; `unknown` would claim nobody looked.
  // Neither axis can carry both halves alone.
  //
  // ⚠ A consumer must render the non-GAAP values as DIFFERENT, never WORSE.
  // The assurance lives in audit_grade; this says only what the figure
  // measures, and a cash-basis figure is not a lesser figure.
  accounting_basis?: string | null;
  // TRANSCRIPTION: how the digits got off the page — 'born_digital' |
  // 'scan_publisher_text' | 'scan_our_ocr' | 'scan_text_unknown' | 'unknown'.
  // NOT NULL with an 'unknown' default and a CHECK constraint, so always one
  // of the five.
  //
  // `born_digital`         the publisher's own file carried real text
  // `scan_publisher_text`  an IMAGE page whose text layer arrived inside the file
  // `scan_our_ocr`         an IMAGE page where WE made the characters
  // `scan_text_unknown`    an image page whose transcriber is not established
  // `unknown`              nobody looked
  //
  // ⚠⚠ ORTHOGONAL TO audit_grade AND accounting_basis. This says nothing about
  // assurance or measurement basis — only who turned the picture into digits.
  // An audited GAAP figure can be `scan_our_ocr`; that is a statement about the
  // PDF, not about the audit.
  //
  // ⚠⚠ NOT A QUALITY LADDER, and a consumer must not render it as one.
  // `scan_our_ocr` is not a worse figure — it is a figure whose transcription
  // Treasury Tracker is accountable for rather than the publisher. The reason
  // the two scan values are distinct is accountability, not accuracy.
  //
  // ⚠ `unknown` means NOBODY HAS LOOKED — most publishers' censuses never
  // scored scan-ness at all. It is an honesty marker, never a synonym for
  // `born_digital`, and the absence of this field is not evidence either.
  transcription?: string | null;
  data_source: string | null;
  data_source_info: {
    displayName: string;
    url: string;
    datasetUrl?: string | null;   // exact dataset URL (data_sources.base_url)
    fetchedAt?: string | null;    // last sync timestamp (data_sources.last_synced_at)
  } | null;
  hierarchy: string[] | null;
  generated_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface TreasuryBudgetCategory {
  id: string;
  budget_id: string;
  parent_id: string | null;
  name: string;
  amount: number;
  percentage: number | null;
  color: string | null;
  description: string | null;
  why_matters: string | null;
  historical_change: number | null;
  item_count: number;
  sort_order: number;
  depth: number;
  link_key: string | null;
}

export interface TreasuryBudgetLineItem {
  id: string;
  category_id: string;
  description: string;
  approved_amount: number | null;
  actual_amount: number | null;
  base_pay: number | null;
  benefits: number | null;
  overtime: number | null;
  other: number | null;
  start_date: string | null;
  vendor: string | null;
  date: string | null;
  payment_method: string | null;
  invoice_number: string | null;
  fund: string | null;
  expense_category: string | null;
}

export interface LinkedTransactionSummary {
  totalAmount: number;
  transactionCount: number;
  vendorCount: number;
  topVendors: Array<{ name: string; amount: number; count: number }>;
  transactions: Array<{
    description: string;
    amount: number;
    vendor: string;
    date: string;
    paymentMethod: string | null;
    invoiceNumber: string | null;
    fund: string;
    expenseCategory: string;
  }>;
  hasMore: boolean;
}

// ---------------------------------------------------------------------------
// Row type helpers (pg query result shapes)
// ---------------------------------------------------------------------------

interface CityRow {
  id: string;
  name: string;
  state: string;
  entity_type: string | null;
  geoid: string | null;
  population: string | null; // bigint returned as string by pg driver
  population_year: string | null; // INTEGER returned as string by node-postgres
  county_id: string | null;
  hero_image_url: string | null;
  created_at: string;
  updated_at: string;
  // Joined from budgets — aggregated as JSON array
  available_datasets: Array<{
    fiscal_year: string; dataset_type: string; period_label: string | null; fund_scope: string;
    basis: string; reporting_entity: string; derivation: string; audit_grade: string;
  }> | null;
  // Only selected in summary mode; the two are mutually exclusive by construction.
  dataset_summary: { years: Array<string | number> | null; dataset_types: string[] | null } | null;
}

// Raw shape of a `?fields=index` row — bigint (fiscal_year -> latest_year)
// comes back from pg as a string or null; see the note on TreasuryCityIndex.
interface CityIndexRow {
  id: string;
  name: string;
  state: string;
  entity_type: string | null;
  county_id: string | null;
  has_data: boolean;
  latest_year: string | null;
}

interface BudgetRow {
  id: string;
  municipality_id: string;
  fiscal_year: string; // bigint returned as string
  dataset_type: string;
  period_label: string | null;
  total_budget: string; // numeric returned as string
  fund_scope: string;   // SCOPE-01; NOT NULL with a 'unknown' default, so always present
  basis: string;        // SCOPE-02; NOT NULL with a 'unknown' default, so always present
  reporting_entity: string; // SCOPE-02; NOT NULL with a 'unknown' default, so always present
  derivation: string;   // SCOPE-04; NOT NULL with a 'published' default, so always present
  audit_grade: string;  // AUDIT-GRADE; NOT NULL with a 'unknown' default, so always present
  accounting_basis: string; // ACCOUNTING-BASIS; NOT NULL with a 'unknown' default + CHECK, so always present
  transcription: string; // TRANSCRIPTION; NOT NULL with a 'unknown' default + CHECK, so always present
  data_source: string | null;
  source_url: string | null;   // municipal attribution (non-federal fallback)
  source_date: string | null;  // municipal attribution (non-federal fallback)
  ds_display_name: string | null;
  ds_url: string | null;
  ds_base_url: string | null;
  ds_last_synced_at: string | null;
  hierarchy: string[] | null;
  generated_at: string | null;
  created_at: string;
  updated_at: string;
}

interface CategoryRow {
  id: string;
  budget_id: string;
  parent_id: string | null;
  name: string;
  amount: string; // numeric
  actual_amount: string | null; // numeric
  percentage: string | null; // numeric
  color: string | null;
  description: string | null;
  why_matters: string | null;
  historical_change: string | null; // numeric
  item_count: string | null; // bigint
  sort_order: string | null; // bigint
  depth: string | null; // bigint
  link_key: string | null;
  // Joined from category_enrichment (may be null if no enrichment found)
  enrich_plain_name: string | null;
  enrich_short_description: string | null;
  enrich_description: string | null;
  enrich_tags: string[] | null;
  enrich_source: string | null;
  enrich_source_label: string | null;
  enrich_source_url: string | null;
  enrich_confidence: string | null;
  // Joined from program_details (federal Tier 2 pilot; null elsewhere)
  origin_program_name: string | null;
  origin_enabling_bill: string | null;
  origin_enabling_bill_url: string | null;
  origin_public_law: string | null;
  origin_public_law_url: string | null;
  origin_enacted_year: string | null; // smallint
  origin_sponsor: string | null;
  origin_sponsor_url: string | null;
  origin_cosponsors_count: string | null; // integer
  origin_cosponsors_url: string | null;
  origin_details: Array<{ field: string; value: string; source_url: string }> | null;
  origin_source_api: string | null;
}

interface LineItemRow {
  id: string;
  category_id: string;
  description: string;
  approved_amount: string | null; // numeric
  actual_amount: string | null; // numeric
  base_pay: string | null; // numeric
  benefits: string | null; // numeric
  overtime: string | null; // numeric
  other: string | null; // numeric
  start_date: string | null;
  vendor: string | null;
  date: string | null;
  payment_method: string | null;
  invoice_number: string | null;
  fund: string | null;
  expense_category: string | null;
}

interface TransactionRow {
  id: string;
  amount: string; // numeric
  description: string | null;
  payment_date: string | null;
  payment_method: string | null;
  invoice_number: string | null;
  fund: string | null;
  expense_category: string | null;
  vendor_name: string | null; // joined from vendors table
}

// ---------------------------------------------------------------------------
// Mappers (explicit camelCase — NEVER spread rows)
// ---------------------------------------------------------------------------

function mapCity(row: CityRow, mode: DatasetsMode = 'full'): TreasuryCity {
  return {
    id: row.id,
    name: row.name,
    state: row.state,
    entity_type: row.entity_type,
    geoid: row.geoid ?? null,
    population: row.population !== null ? Number(row.population) : null,
    population_year: row.population_year !== null ? Number(row.population_year) : null,
    county_id: row.county_id ?? null,
    hero_image_url: row.hero_image_url,
    created_at: row.created_at,
    updated_at: row.updated_at,
    // ⚠ EXACTLY ONE of these is present. A response carrying both would let a
    // consumer read whichever it happened to check and silently disagree with
    // another consumer reading the other.
    ...(mode === 'summary'
      ? {
        dataset_summary: {
          // ⚠ node-postgres returns bigint as a string; the years drive a year
          // picker and a `FY2010-FY2025` range label, so they must be numbers.
          years: (row.dataset_summary?.years ?? []).map(Number).sort((a, b) => b - a),
          dataset_types: [...(row.dataset_summary?.dataset_types ?? [])].sort(),
        },
      }
      : {
        available_datasets: (row.available_datasets ?? []).map((d) => ({
          fiscal_year: Number(d.fiscal_year),
          dataset_type: d.dataset_type,
          period_label: d.period_label ?? null,
          fund_scope: d.fund_scope,
          basis: d.basis,
          reporting_entity: d.reporting_entity,
          derivation: d.derivation,
          audit_grade: d.audit_grade,
        })),
      }),
  };
}

function mapBudget(row: BudgetRow): TreasuryBudget {
  return {
    id: row.id,
    municipality_id: row.municipality_id,
    fiscal_year: Number(row.fiscal_year),
    dataset_type: row.dataset_type,
    period_label: row.period_label ?? null,
    total_budget: Number(row.total_budget),
    fund_scope: row.fund_scope,
    basis: row.basis,
    reporting_entity: row.reporting_entity,
    derivation: row.derivation,
    audit_grade: row.audit_grade,
    accounting_basis: row.accounting_basis,
    transcription: row.transcription,
    data_source: row.data_source,
    data_source_info: dataSourceInfoFor(row),
    hierarchy: row.hierarchy,
    generated_at: row.generated_at,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function mapCategory(row: CategoryRow): TreasuryBudgetCategory {
  return {
    id: row.id,
    budget_id: row.budget_id,
    parent_id: row.parent_id,
    name: row.name,
    amount: Number(row.amount),
    percentage: row.percentage !== null ? Number(row.percentage) : null,
    color: row.color,
    description: row.description,
    why_matters: row.why_matters,
    historical_change: row.historical_change !== null ? Number(row.historical_change) : null,
    item_count: row.item_count !== null ? Number(row.item_count) : 0,
    sort_order: row.sort_order !== null ? Number(row.sort_order) : 0,
    depth: row.depth !== null ? Number(row.depth) : 0,
    link_key: row.link_key,
  };
}

function mapLineItem(row: LineItemRow): TreasuryBudgetLineItem {
  return {
    id: row.id,
    category_id: row.category_id,
    description: row.description,
    approved_amount: row.approved_amount !== null ? Number(row.approved_amount) : null,
    actual_amount: row.actual_amount !== null ? Number(row.actual_amount) : null,
    base_pay: row.base_pay !== null ? Number(row.base_pay) : null,
    benefits: row.benefits !== null ? Number(row.benefits) : null,
    overtime: row.overtime !== null ? Number(row.overtime) : null,
    other: row.other !== null ? Number(row.other) : null,
    start_date: row.start_date,
    vendor: row.vendor,
    date: row.date,
    payment_method: row.payment_method,
    invoice_number: row.invoice_number,
    fund: row.fund,
    expense_category: row.expense_category,
  };
}

// ---------------------------------------------------------------------------
// Public read functions
// ---------------------------------------------------------------------------

/**
 * Fetch all cities ordered by name.
 */
/**
 * The per-row `available_datasets` array, and the compact alternative.
 *
 * ── ⚠⚠ WHY A SUMMARY MODE EXISTS ───────────────────────────────────────────
 *
 * `available_datasets` carries ONE ENTRY PER BUDGET ROW. Measured 2026-09-01 it
 * is 111,776 entries and **97.1% of a 23.5 MB response** — and this endpoint is
 * fetched on every Treasury Tracker page load, largely to look up ONE id.
 *
 * It also grows with the database, so it is a tax on loading data: the Michigan
 * statewide sweep took this response from 18.4 MB to 23.5 MB by itself, and
 * Michigan's remaining townships and villages would roughly double it again.
 * Every future statewide sweep pays the same toll.
 *
 * The full per-(year, dataset_type, scope, basis, derivation, audit_grade)
 * detail is only needed for the ONE entity a reader is looking at, and that is
 * `getCityById`, which returns it unchanged. What a LIST needs is: does this
 * entity have data, which years, which dataset types.
 *
 * ⚠ SUMMARY MODE IS OPT-IN AND THE DEFAULT IS BYTE-FOR-BYTE UNCHANGED. Trimming
 * by default would be a silent breaking change for any consumer outside this
 * repo, and this response is a documented cross-app contract.
 *
 * ⚠ It does NOT weaken the first-paint guarantee that put `derivation` and
 * `audit_grade` on these entries. That guarantee is about the entity being
 * RENDERED; a caller in summary mode fetches that one entity in full.
 */
export type DatasetsMode = 'full' | 'summary';

/**
 * ⚠⚠⚠ FULL MODE KEEPS THE OLD JOIN-AND-GROUP-BY SHAPE, DELIBERATELY. Index and
 * summary mode moved to a lateral (see AGG_INDEX); this one did not, and the
 * reason is measured, not cautious.
 *
 * `ORDER BY b.fiscal_year DESC` leaves TIES UNSPECIFIED, and entities routinely
 * hold several rows per year (two fund scopes, two bases). In the join shape the
 * tie order falls out of the merge join's input order; in a lateral it falls out
 * of the per-entity index scan. Both are valid SQL, and they disagree. Measured
 * on Michigan: same 1,857 entities, same counts, **1,857 of 1,857 rows with a
 * different `available_datasets` array order** — digest 4f5ce223… versus
 * eab299dd….
 *
 * This response is a documented cross-app contract that promises full mode is
 * byte-for-byte unchanged, so that reordering is a breaking change for any
 * consumer that reads the array positionally. Adding a tiebreak would fix the
 * ambiguity but change today's bytes too, which is the same breakage.
 *
 * ⚠ Full mode can afford the slower shape: an unfiltered full list is REFUSED
 * (FULL_LIST_TOO_LARGE), so it only ever runs behind a slug/state/type/county
 * filter and never scans the fleet. Summary mode is the one the landing page
 * calls with no filter, and the one that was costing 1.8s.
 */
const DATASETS_FULL = `COALESCE(
              json_agg(
                json_build_object('fiscal_year', b.fiscal_year, 'dataset_type', b.dataset_type,
                                 'period_label', b.period_label, 'fund_scope', b.fund_scope,
                                 'basis', b.basis, 'reporting_entity', b.reporting_entity,
                                 'derivation', b.derivation, 'audit_grade', b.audit_grade)
                ORDER BY b.fiscal_year DESC
              ) FILTER (WHERE b.id IS NOT NULL),
              '[]'
            ) AS available_datasets`;

// ⚠ DISTINCT inside the aggregate, not afterwards: an entity with two fund
// scopes emits two rows per (year, dataset_type), and Michigan has 16 years of
// them. Aggregating first and de-duplicating in JS would ship the very bytes
// this mode exists to avoid.
const AGG_SUMMARY = `json_agg(DISTINCT b.fiscal_year)  AS years,
              json_agg(DISTINCT b.dataset_type) AS dataset_types`;

const DATASETS_SUMMARY = `json_build_object(
              'years', COALESCE(s.years, '[]'),
              'dataset_types', COALESCE(s.dataset_types, '[]')
            ) AS dataset_summary`;

/**
 * Optional narrowings for GET /api/treasury/cities.
 *
 * ⚠⚠ EVERY ONE OF THESE IS A WHERE CLAUSE AND NOTHING ELSE. The join, the
 * GROUP BY, the HAVING "has a budget or is a grouper county" contract, the
 * column list and the ORDER BY are untouched, so a row that comes back is
 * byte-for-byte the row the unfiltered list would have carried — or nothing.
 * Same property as `slug`, and for the same reason (TT #158).
 *
 * ⚠ `entityTypes` is supplied BY THE CALLER. This service deliberately does not
 * know what "city-tier" means: Treasury Tracker owns that definition in
 * `src/utils/cityTierTypes.ts`, with a test policing copies of it, because four
 * divergent copies once made PA's 949 boroughs invisible to their own county's
 * panel.
 */
export interface CityFilters {
  entityTypes?: string[];
  state?: string;
  countyId?: string;
  /**
   * ⚠ The ONLY filter that changes COLUMNS rather than rows. Opt-in for the
   * same reason as `datasets=summary`: this endpoint is a cross-app contract,
   * so the default response must stay byte-for-byte identical.
   *
   * Measured 2026-09-22: 3.05 MB -> 1,127 KB for all 8,149 rows, because
   * `dataset_summary` is most of the weight. It exists for Treasury Tracker's
   * entity switcher and landing search, which need names to match on and a
   * has-data flag — nothing else.
   */
  fields?: 'index';
}

/**
 * The lean row shape for `?fields=index` — see the note on `CityFilters.fields`.
 */
export interface TreasuryCityIndex {
  id: string;
  name: string;
  state: string;
  entity_type: string | null;
  county_id: string | null;
  /**
   * `false` for a HAVING-admitted grouper county — one whose row is present
   * only because it has children, not because it has budgets of its own.
   * That is existing behaviour, not a new semantic: `dataset_summary.years`
   * is already `[]` for the same row in the non-index shape.
   */
  has_data: boolean;
  /**
   * The newest fiscal year this entity has a budget row for, or null when it
   * has none. ⚠ Carried in the index because Treasury Tracker's landing search
   * prints it beside every result; without it that label silently blanks.
   * Costs ~5 bytes/row (~40 KB on a 1,127 KB payload).
   */
  latest_year: number | null;
}

/**
 * ⚠⚠⚠ EVERY AGGREGATE HERE RUNS INSIDE THE LATERAL IN `getCities`, AND THAT IS
 * NOT A STYLE CHOICE — IT IS THE DIFFERENCE BETWEEN AN INDEX-ONLY SCAN AND
 * 585,630 HEAP FETCHES.
 *
 * `idx_budget_municipality_year_type` is UNIQUE on
 * (municipality_id, fiscal_year, dataset_type, period_label, fund_scope, basis).
 * It already carries everything the index and summary modes need. The previous
 * shape joined municipalities to budgets and asked `COUNT(b.id) > 0` in a
 * HAVING — and `b.id` IS NOT IN THAT INDEX, so Postgres had to visit the heap
 * for all 585,630 budget rows just to prove a count was non-zero. Measured:
 *
 *     before  1,784 ms   607,714 buffers   Index Scan     (heap for every row)
 *     after     737 ms   216,570 buffers   Index Only Scan
 *
 * ⚠ So DO NOT reintroduce a column from `budgets` that this index lacks into a
 * list query's aggregate or predicate. `id`, `reporting_entity`, `derivation`
 * and `audit_grade` are the ones that will silently cost you the index-only
 * scan. Full mode already pays it, which is survivable only because an
 * unfiltered full list is refused (FULL_LIST_TOO_LARGE) — it never runs wide.
 *
 * ⚠⚠ LATERAL, NOT A CTE. A plain `GROUP BY municipality_id` CTE benchmarks the
 * same on the unfiltered list (676 ms) but would aggregate ALL 585,630 budget
 * rows even for `?slug=plano-tx`, making every narrow query dramatically worse.
 * The lateral lets the municipality filters prune before the aggregate runs.
 *
 * ⭐ Equivalence was PROVEN, not argued: old and new shapes compared on
 * production data gave 11,197 rows each, md5 digest
 * `594e1f2c0e3321fc1f9426c66731a950` both ways, and zero rows in either
 * direction of an EXCEPT. A rewrite of a documented cross-app contract gets
 * checked that way or not at all.
 */
const AGG_INDEX = `MAX(b.fiscal_year) AS latest_year`;

const COLUMNS_INDEX = `m.id, m.name, m.state, m.entity_type, m.county_id,
            (s.budget_count > 0) AS has_data,
            s.latest_year`;

/**
 * The `?entity_type=` whitelist and its validator now live in `./entityTypes.js`
 * — pure, importable without this module's `./db.js` dependency, which
 * `process.exit(1)`s at load with no DATABASE_URL. Re-exported here so every
 * existing consumer (routes/treasury.ts) keeps its import unchanged.
 */
export { KNOWN_ENTITY_TYPES, parseEntityTypes } from './entityTypes.js';

const CITIES_INDEX_TTL_MS = 15 * 60 * 1000;
let citiesIndexCache: { at: number; value: TreasuryCityIndex[] } | null = null;
/** For tests: forget the kept list. */
export function resetCitiesIndexCache(): void { citiesIndexCache = null; }

/**
 * The full entity list, or — with `slug` — the single entity addressed by it.
 * `filters` (entityTypes/state/countyId/fields) narrow it further; see
 * `CityFilters` for what each one does and the contract it must preserve.
 *
 * ⚠⚠ THE SLUG FILTER IS A WHERE CLAUSE AND NOTHING ELSE. Every other part of
 * the query (the LEFT JOIN, the GROUP BY, the HAVING "has a budget or is a
 * grouper county" contract, the column list, the ORDER BY) is untouched, so a
 * slug lookup returns exactly the row the unfiltered list would have contained
 * — or nothing. It can never surface an entity the list would have hidden, and
 * it can never return a DIFFERENT entity: no match is an empty array, which is
 * what lets TT keep resolving an unmatched slug to `not_found` rather than
 * substituting someone else's budget (TT #158). The same property is required
 * of every filter in `CityFilters` — see its doc comment.
 *
 * WHY: financials.empowered.vote downloads this entire list — 8,149 entities,
 * 3.2 MB uncompressed — to read ONE 309-byte row, because the only thing it
 * does with the list is turn `?entity=empowered-vote-ca` into an id. That is
 * 0.0097% of the payload, and it is 76% of that page's critical path. The list
 * is also O(total entities): TT #125 cut it 23.5 MB -> 1.1 MB, and it is back
 * to 3.2 MB purely because the entity count went 1,144 -> 8,149. Trimming the
 * constant again would not stop it regrowing; not fetching it does.
 *
 * ⚠ Uses SLUG_SQL, the same expression GET /treasury/coverage publishes, so
 * there is ONE slug definition on this side and it already carries the
 * byte-identical-to-TT's-toSlug warning.
 */
export async function getCities(
  mode: DatasetsMode = 'full',
  slug?: string,
  filters: CityFilters = {}
): Promise<TreasuryCity[] | TreasuryCityIndex[]> {
  const conds: string[] = [];
  const vals: unknown[] = [];

  if (slug) { vals.push(slug); conds.push(`${SLUG_SQL} = $${vals.length}`); }
  if (filters.entityTypes?.length) {
    vals.push(filters.entityTypes);
    conds.push(`m.entity_type = ANY($${vals.length})`);
  }
  if (filters.state) { vals.push(filters.state); conds.push(`m.state = $${vals.length}`); }
  if (filters.countyId) { vals.push(filters.countyId); conds.push(`m.county_id = $${vals.length}`); }

  const index = filters.fields === 'index';

  // The whole index list is the same answer for everyone and read ~22 MB from disk per call (about 110
  // calls a day, 2026-12-30), so one copy is kept for 15 minutes. A new entity can appear that much later.
  const wholeIndex = index && conds.length === 0;
  if (wholeIndex && citiesIndexCache && Date.now() - citiesIndexCache.at < CITIES_INDEX_TTL_MS) {
    return citiesIndexCache.value;
  }

  // ⚠⚠ TWO SHAPES, AND THE SPLIT IS LOAD-BEARING. Index and summary mode read
  // only columns `idx_budget_municipality_year_type` already carries, so they
  // aggregate inside a lateral and get an index-only scan (1,784ms -> 737ms on
  // the unfiltered list). Full mode cannot: its array order would change, which
  // for a documented contract is a breaking change. See DATASETS_FULL.
  const useLateral = index || mode === 'summary';

  // ⚠ Moving the budget-bearing rule from HAVING to WHERE is the SAME rule:
  // every `conds` entry filters `m` alone, so AND-ing them changes nothing about
  // which rows survive. `s` is a bare aggregate with no GROUP BY, so the lateral
  // always yields exactly one row — count 0 when the entity has no budgets —
  // which is why `s.budget_count > 0` stands in for `COUNT(b.id) > 0`.
  const BUDGET_BEARING = (countExpr: string) => `${countExpr} > 0
        OR (m.entity_type = 'county' AND EXISTS (
              SELECT 1 FROM treasury.municipalities child WHERE child.county_id = m.id
            ))`;

  const projection = index
    ? COLUMNS_INDEX
    : `m.id, m.name, m.state, m.entity_type, m.geoid, m.population, m.population_year, m.county_id, m.hero_image_url,
            m.created_at, m.updated_at,
            ${mode === 'summary' ? DATASETS_SUMMARY : DATASETS_FULL}`;

  const body = useLateral
    ? `FROM treasury.municipalities m
     LEFT JOIN LATERAL (
       -- ⚠ The lateral's WHERE shares a line with its FROM ON PURPOSE. The row
       -- contract tests in treasuryService.cities.test.ts identify the OUTER
       -- WHERE clause with a start-of-line anchored regex -- "a real WHERE
       -- clause starts its own line". Breaking this one onto its own line makes
       -- that regex match the lateral's correlation instead, and the test that
       -- proves a filter cannot change WHICH entity comes back silently starts
       -- checking nothing.
       SELECT COUNT(*) AS budget_count,
              ${index ? AGG_INDEX : AGG_SUMMARY}
         FROM treasury.budgets b WHERE b.municipality_id = m.id
     ) s ON true
     WHERE ${[...conds, `(${BUDGET_BEARING('s.budget_count')})`].join(' AND ')}`
    : `FROM treasury.municipalities m
     LEFT JOIN treasury.budgets b ON b.municipality_id = m.id
     ${conds.length ? `WHERE ${conds.join(' AND ')}` : ''}
     GROUP BY m.id
     HAVING ${BUDGET_BEARING('COUNT(b.id)')}`;

  const { rows } = await pool.query<CityRow | CityIndexRow>(
    `SELECT ${projection}
     ${body}
     ORDER BY m.name`,
    vals
  );
  if (!index) return (rows as CityRow[]).map((r) => mapCity(r, mode));

  const list: TreasuryCityIndex[] = (rows as CityIndexRow[]).map((r) => ({
    id: r.id, name: r.name, state: r.state, entity_type: r.entity_type,
    county_id: r.county_id ?? null, has_data: Boolean(r.has_data),
    // ⚠ node-postgres returns bigint (fiscal_year) as a JS string; a raw
    // passthrough would put "2024" where the frontend expects a number.
    latest_year: r.latest_year !== null && r.latest_year !== undefined ? Number(r.latest_year) : null,
  }));
  // An empty list is never the real answer, so it is not kept.
  if (wholeIndex && list.length > 0) citiesIndexCache = { at: Date.now(), value: list };
  return list;
}

/**
 * Names an entity used to be published under, for Treasury Tracker's
 * `?entity=` deep links.
 *
 * WHY: a state publisher renaming a city forks or renames the TT entity, and
 * every link ever shared to the old slug dies. The MN OSA renamed Birchwood to
 * Birchwood Village between its FY2020 and FY2021 filings; TT merged the two
 * entities (TT PR #185) and `birchwood-mn` stopped resolving.
 *
 * ⚠⚠ EMITS SLUGS, from the same `slugSql` the coverage catalog uses. An earlier
 * draft served names only, reasoning that a second implementation of the slug
 * format would drift silently. That reasoning was wrong here: this service
 * ALREADY owns a slug expression (`SLUG_SQL`, right above), and
 * GET /api/treasury/coverage already emits `slug` for exactly the stated reason
 * — "no consumer ever reconstructs TT's `toSlug` and drifts". Withholding slugs
 * would not remove an implementation, it would force every consumer that is not
 * TT to write one. `label`/`slug` mirrors the coverage record shape.
 *
 * CONTRACT: rows are NOT filtered against /cities' budget-bearing rule. An
 * alias naming an entity that /cities omits is handled by the consumer, which
 * treats a target it cannot find as not-found rather than inventing one.
 */
export interface TreasuryEntityAlias {
  slug: string;
  label: string;
  canonicalSlug: string;
  canonicalLabel: string;
}

export async function getEntityAliases(): Promise<TreasuryEntityAlias[]> {
  const { rows } = await pool.query<{
    slug: string;
    label: string;
    canonical_slug: string;
    canonical_label: string;
  }>(
    `SELECT ${slugSql('a.alias_name', 'a.state')} AS slug,
            a.alias_name                          AS label,
            ${SLUG_SQL}                           AS canonical_slug,
            m.name                                AS canonical_label
       FROM treasury.municipality_aliases a
       JOIN treasury.municipalities m ON m.id = a.municipality_id
      ORDER BY a.alias_name`
  );
  return rows.map((r) => ({
    slug: r.slug,
    label: r.label,
    canonicalSlug: r.canonical_slug,
    canonicalLabel: r.canonical_label,
  }));
}

/**
 * Fetch a single city by UUID. Returns null if not found OR if the municipality
 * has no associated budgets.
 *
 * CONTRACT: matches getCities() — returns a municipality with at least one
 * budget (HAVING COUNT(b.id) > 0), OR a county entity that is referenced as a
 * parent by at least one other municipality's county_id (an intentional
 * budget-less "grouper" county, e.g. Orange County, whose cities carry the data).
 * A non-county municipality with no budget rows still returns null rather than an
 * entity with an empty available_datasets array — this prevents URL-based
 * navigation from resolving to a city that the EntitySwitcher would hide (its
 * available_datasets guard) while its budget load silently fails. Grouper counties
 * are exempt because they are navigation hubs by design (breadcrumb chain +
 * CitiesInCountyPanel), not failed budget loads.
 */
export async function getCityById(id: string): Promise<TreasuryCity | null> {
  const { rows } = await pool.query<CityRow>(
    `SELECT m.id, m.name, m.state, m.entity_type, m.population, m.population_year, m.county_id, m.hero_image_url,
            m.created_at, m.updated_at,
            COALESCE(
              json_agg(
                json_build_object('fiscal_year', b.fiscal_year, 'dataset_type', b.dataset_type,
                                 'period_label', b.period_label, 'fund_scope', b.fund_scope,
                                 'basis', b.basis, 'reporting_entity', b.reporting_entity,
                                 'derivation', b.derivation, 'audit_grade', b.audit_grade)
                ORDER BY b.fiscal_year DESC
              ) FILTER (WHERE b.id IS NOT NULL),
              '[]'
            ) AS available_datasets
     FROM treasury.municipalities m
     LEFT JOIN treasury.budgets b ON b.municipality_id = m.id
     WHERE m.id = $1
     GROUP BY m.id
     HAVING COUNT(b.id) > 0
        OR (m.entity_type = 'county' AND EXISTS (
              SELECT 1 FROM treasury.municipalities child WHERE child.county_id = m.id
            ))`,
    [id]
  );
  return rows.length > 0 ? mapCity(rows[0]) : null;
}

/**
 * Fetch budgets for a city, optionally filtered by fiscal year.
 */
export async function getBudgetsByCityId(
  cityId: string,
  fiscalYear?: number
): Promise<TreasuryBudget[]> {
  if (fiscalYear !== undefined) {
    const { rows } = await pool.query<BudgetRow>(
      `SELECT b.id, b.municipality_id, b.fiscal_year, b.dataset_type, b.period_label, b.total_budget,
              b.fund_scope, b.basis, b.reporting_entity, b.derivation, b.audit_grade, b.accounting_basis,
              b.transcription,
              b.data_source, b.source_url, b.source_date,
              sr.display_name AS ds_display_name, sr.url AS ds_url,
            dsrc.base_url AS ds_base_url, dsrc.last_synced_at AS ds_last_synced_at,
              b.hierarchy, b.generated_at, b.created_at, b.updated_at
       FROM treasury.budgets b
       LEFT JOIN treasury.source_registry sr ON sr.id = b.data_source_id
     LEFT JOIN LATERAL (
       SELECT d.base_url, d.last_synced_at FROM treasury.data_sources d
       WHERE d.name = b.data_source AND d.municipality_id = b.municipality_id
       ORDER BY d.last_synced_at DESC NULLS LAST LIMIT 1
     ) dsrc ON true
       WHERE b.municipality_id = $1 AND b.fiscal_year = $2
       ORDER BY b.fiscal_year DESC`,
      [cityId, fiscalYear]
    );
    return rows.map(mapBudget);
  }

  const { rows } = await pool.query<BudgetRow>(
    `SELECT b.id, b.municipality_id, b.fiscal_year, b.dataset_type, b.period_label, b.total_budget,
              b.fund_scope, b.basis, b.reporting_entity, b.derivation, b.audit_grade, b.accounting_basis,
              b.transcription,
            b.data_source, b.source_url, b.source_date,
            sr.display_name AS ds_display_name, sr.url AS ds_url,
            dsrc.base_url AS ds_base_url, dsrc.last_synced_at AS ds_last_synced_at,
            b.hierarchy, b.generated_at, b.created_at, b.updated_at
     FROM treasury.budgets b
     LEFT JOIN treasury.source_registry sr ON sr.id = b.data_source_id
     LEFT JOIN LATERAL (
       SELECT d.base_url, d.last_synced_at FROM treasury.data_sources d
       WHERE d.name = b.data_source AND d.municipality_id = b.municipality_id
       ORDER BY d.last_synced_at DESC NULLS LAST LIMIT 1
     ) dsrc ON true
     WHERE b.municipality_id = $1
     ORDER BY b.fiscal_year DESC`,
    [cityId]
  );
  return rows.map(mapBudget);
}

// ── Federal context (Phase 45) ───────────────────────────────────────────────
// Serves treasury.federal_annual_summary + treasury.federal_context_metrics —
// the always-sourced landing data for the United States entity. Every row
// carries source_name/source_url/source_date written by the Phase 44 loaders.

export interface FederalAnnualSummaryRow {
  fiscal_year: number;
  receipts: number;
  outlays: number;
  surplus_or_deficit: number;
  mandatory: number | null;
  discretionary_defense: number | null;
  discretionary_nondefense: number | null;
  net_interest: number | null;
  source_name: string;
  source_url: string;
  source_date: string;
}

export interface FederalContextMetric {
  value: number;
  as_of_date: string;
  label: string;
  source_name: string;
  source_url: string;
  source_date: string;
}

export interface FederalContext {
  annual_summary: FederalAnnualSummaryRow[];
  metrics: Record<string, FederalContextMetric>;
  source_display_names: Record<string, string>;
}

export async function getFederalContext(): Promise<FederalContext> {
  const { rows: summaryRows } = await pool.query(
    `SELECT fiscal_year, receipts, outlays, surplus_or_deficit, mandatory,
            discretionary_defense, discretionary_nondefense, net_interest,
            source_name, source_url, source_date
     FROM treasury.federal_annual_summary
     ORDER BY fiscal_year`
  );

  const { rows: metricRows } = await pool.query(
    `SELECT metric_key, value, as_of_date, label, source_name, source_url, source_date
     FROM treasury.federal_context_metrics`
  );

  const { rows: registryRows } = await pool.query(
    `SELECT name, display_name FROM treasury.source_registry`
  );

  const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

  const annual_summary: FederalAnnualSummaryRow[] = summaryRows.map((r) => ({
    fiscal_year: Number(r.fiscal_year),
    receipts: Number(r.receipts),
    outlays: Number(r.outlays),
    surplus_or_deficit: Number(r.surplus_or_deficit),
    mandatory: num(r.mandatory),
    discretionary_defense: num(r.discretionary_defense),
    discretionary_nondefense: num(r.discretionary_nondefense),
    net_interest: num(r.net_interest),
    source_name: r.source_name,
    source_url: r.source_url,
    source_date: r.source_date,
  }));

  const metrics: Record<string, FederalContextMetric> = {};
  for (const r of metricRows) {
    metrics[r.metric_key] = {
      value: Number(r.value),
      as_of_date: r.as_of_date,
      label: r.label,
      source_name: r.source_name,
      source_url: r.source_url,
      source_date: r.source_date,
    };
  }

  const source_display_names: Record<string, string> = {};
  for (const r of registryRows) source_display_names[r.name] = r.display_name;

  return { annual_summary, metrics, source_display_names };
}

// ── Org financial summary (Treasury Tracker cross-team request 2026-06-20) ────
// Serves treasury.org_financial_summary_live — one reconciled per-org (municipality_id +
// fiscal_year) financial row for the donor-facing transparency view. Every row carries
// source_name/source_url/source_date (the always-sourced standard). goal_amount/goal_label
// are added by a forward migration (Treasury Tracker Phase 76); `SELECT *` + `?? null` keeps
// this forward-safe — the two columns serve automatically once they exist, null until then.
//
// ⚠ `SELECT *` alone is NOT enough for a new column to reach the client: every field is
// mapped explicitly below, so a column added upstream must also be added to the interface
// and the returned object. (The pre-existing comment above overstated this.)
//
// ── pending_gross (Treasury Tracker, 2026-09-22) ─────────────────────────────
// The source is now the VIEW treasury.org_financial_summary_live, which adds
// `pending_gross`: donations received through the Givebutter webhook since the last
// reconcile. It is DERIVED from surviving webhook line items on every read and stored
// nowhere, so it cannot drift or double-count — the Treasury loader already drops webhook
// rows once an export absorbs them, so a surviving row is by construction not in the base.
//
// ⚠⚠ pending_gross is RAISED, never ON HAND. `balance` and `runway_months` are
// bank-sourced and deliberately DO NOT move when a donation arrives: the money sits with
// the platform until payout, minus fees. Do not add pending_gross to balance anywhere
// downstream.
//
// ── recon_* removed (Treasury Tracker, 2026-11-25) ──────────────────────────
// The columns `recon_variance`, `recon_explanation` and `recon_by_source` are still
// written by the loader's own tooling but are NO LONGER SERVED. The reconciliation gap
// between platform-reported donations and bank deposits is an operator diagnostic: it
// moves for mundane reasons (a payout crossing a year boundary, a platform balance not
// yet transferred) that a reader cannot evaluate, so publishing it undermines confidence
// in figures that are themselves correct. Reconciliation now runs for the operator at the
// console and stops there. `unmatched_deposits` is deliberately KEPT — a deposit nobody
// can account for is an anomaly worth publishing; arithmetic about timing is not.
//
// The view is `security_invoker`, so the RLS of the underlying tables still applies to
// whichever role this pool connects as — reading it is exactly as privileged as reading
// the table was.
export interface OrgFinancialSummary {
  municipality_id: string;
  fiscal_year: number;
  balance: number;
  balance_as_of: string;
  monthly_burn: number;
  burn_window_months: number;
  runway_months: number | null;
  income_gross: number;
  income_fees: number;
  income_net: number;
  /**
   * Donations received since the last reconcile (Givebutter webhook), gross.
   * 0 when everything is already reconciled. RAISED, not ON HAND — see the note above.
   * Gross because the platform fee is only known at payout; do not estimate one.
   */
  pending_gross: number;
  income_by_source: { source: string; gross: number; fee: number; net: number }[];
  /** An unexplained deposit IS publishable — see the recon_* note above. */
  unmatched_deposits: { date: string; amount: number; description: string }[];
  goal_amount: number | null; // NEW (Treasury Tracker Phase 76 migration; null until it lands)
  goal_label: string | null; //  NEW (Treasury Tracker Phase 76 migration; null until it lands)
  source_name: string;
  source_url: string | null;
  source_date: string;
}

/**
 * Fetch the reconciled financial summary for an org by municipality UUID.
 * Returns the row for the given fiscal_year, or the latest FY row when omitted.
 * Returns null if no row exists for that org/FY.
 */
export async function getOrgFinancialSummary(
  municipalityId: string,
  fiscalYear?: number
): Promise<OrgFinancialSummary | null> {
  const { rows } =
    fiscalYear !== undefined
      ? await pool.query(
          `SELECT * FROM treasury.org_financial_summary_live
           WHERE municipality_id = $1 AND fiscal_year = $2
           LIMIT 1`,
          [municipalityId, fiscalYear]
        )
      : await pool.query(
          `SELECT * FROM treasury.org_financial_summary_live
           WHERE municipality_id = $1
           ORDER BY fiscal_year DESC
           LIMIT 1`,
          [municipalityId]
        );
  if (rows.length === 0) return null;
  const r = rows[0];
  const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
  const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
  return {
    municipality_id: r.municipality_id,
    fiscal_year: Number(r.fiscal_year),
    balance: Number(r.balance),
    balance_as_of: r.balance_as_of,
    monthly_burn: Number(r.monthly_burn),
    burn_window_months: Number(r.burn_window_months),
    runway_months: num(r.runway_months),
    income_gross: Number(r.income_gross),
    income_fees: Number(r.income_fees),
    income_net: Number(r.income_net),
    // `?? 0` keeps this safe if the view has not been applied yet in some environment:
    // absent column -> 0 pending, i.e. exactly the old behaviour.
    pending_gross: Number(r.pending_gross ?? 0),
    income_by_source: arr(r.income_by_source),
    unmatched_deposits: arr(r.unmatched_deposits),
    goal_amount: num(r.goal_amount), // undefined (column absent) -> null
    goal_label: r.goal_label ?? null,
    source_name: r.source_name,
    source_url: r.source_url ?? null,
    source_date: r.source_date,
  };
}

// Enrichment: plain-language context for opaque fund/category names
export interface CategoryEnrichment {
  plainName: string;
  shortDescription: string;
  description: string;
  tags: string[];
  source: string;        // 'official' | 'hybrid' | 'ai'
  sourceLabel: string | null;
  sourceUrl: string | null;
  confidence: string;    // 'high' | 'medium' | 'low'
}

// Program origins (Tier 2 details, federal pilot): enabling statute, public law,
// sponsor — structured rows fetched from Congress.gov/GovInfo, every claim with
// a paired URL to its official record. Sponsor fields are null for pre-1973
// laws (no structured sponsor data exists); details carries the boundary note.
export interface ProgramOrigins {
  programName: string;
  enablingBill: string | null;
  enablingBillUrl: string | null;
  publicLaw: string | null;
  publicLawUrl: string | null;
  enactedYear: number | null;
  sponsor: string | null;
  sponsorUrl: string | null;
  cosponsorsCount: number | null;
  cosponsorsUrl: string | null;
  details: Array<{ field: string; value: string; source_url: string }> | null;
  sourceApi: string;
}

// Nested category with subcategories and lineItems for the frontend (camelCase)
export interface NestedCategory {
  name: string;
  amount: number;
  actualAmount?: number;
  percentage: number;
  color: string;
  description?: string;
  whyMatters?: string;
  historicalChange?: number | null;
  items: number;
  linkKey?: string;
  enrichment?: CategoryEnrichment | null;
  programOrigins?: ProgramOrigins | null;
  subcategories?: NestedCategory[];
  lineItems?: Array<{
    description: string;
    // ⚠⚠ NULLABLE, AND THE NULL IS THE POINT. `approved_amount` is NULL for
    // every source that publishes no adopted budget -- the WA SAO loader writes
    // `aa: null` on purpose, because a BARS or GAAP statement reports what was
    // SPENT and never what was budgeted. Typing these `number` forced the
    // mapper to invent a 0, and Treasury Tracker published "Budgeted $0 /
    // Actual $140,249,393" for the City of Redmond.
    approvedAmount: number | null;
    actualAmount: number | null;
    basePay?: number | null;
    benefits?: number | null;
    overtime?: number | null;
    other?: number | null;
    startDate?: string | null;
    vendor?: string | null;
    date?: string | null;
    paymentMethod?: string | null;
    invoiceNumber?: string | null;
    fund?: string | null;
    expenseCategory?: string | null;
  }>;
}

/**
 * Fetch a budget by UUID with nested category tree + lineItems.
 * Returns null if not found.
 */
export async function getBudgetById(
  id: string
): Promise<(TreasuryBudget & { categories: NestedCategory[] }) | null> {
  const { rows: budgetRows } = await pool.query<BudgetRow>(
    `SELECT b.id, b.municipality_id, b.fiscal_year, b.dataset_type, b.period_label, b.total_budget,
              b.fund_scope, b.basis, b.reporting_entity, b.derivation, b.audit_grade, b.accounting_basis,
              b.transcription,
            b.data_source, b.source_url, b.source_date,
            sr.display_name AS ds_display_name, sr.url AS ds_url,
            dsrc.base_url AS ds_base_url, dsrc.last_synced_at AS ds_last_synced_at,
            b.hierarchy, b.generated_at, b.created_at, b.updated_at
     FROM treasury.budgets b
     LEFT JOIN treasury.source_registry sr ON sr.id = b.data_source_id
     LEFT JOIN LATERAL (
       SELECT d.base_url, d.last_synced_at FROM treasury.data_sources d
       WHERE d.name = b.data_source AND d.municipality_id = b.municipality_id
       ORDER BY d.last_synced_at DESC NULLS LAST LIMIT 1
     ) dsrc ON true
     WHERE b.id = $1`,
    [id]
  );

  if (budgetRows.length === 0) return null;

  const budget = mapBudget(budgetRows[0]);

  // Fetch all categories, LEFT JOIN enrichment (municipality-specific preferred over universal)
  const { rows: categoryRows } = await pool.query<CategoryRow>(
    `SELECT bc.id, bc.budget_id, bc.parent_id, bc.name, bc.amount, bc.actual_amount, bc.percentage, bc.color,
            bc.description, bc.why_matters, bc.historical_change, bc.item_count, bc.sort_order,
            bc.depth, bc.link_key,
            -- Enrichment: prefer municipality-specific over universal (NULL municipality_id)
            COALESCE(e_city.plain_name,     e_univ.plain_name)     AS enrich_plain_name,
            COALESCE(e_city.short_description, e_univ.short_description) AS enrich_short_description,
            COALESCE(e_city.description,    e_univ.description)    AS enrich_description,
            COALESCE(e_city.tags,           e_univ.tags)           AS enrich_tags,
            COALESCE(e_city.source,         e_univ.source)         AS enrich_source,
            COALESCE(e_city.source_label,   e_univ.source_label)   AS enrich_source_label,
            COALESCE(e_city.source_url,     e_univ.source_url)     AS enrich_source_url,
            COALESCE(e_city.confidence,     e_univ.confidence)     AS enrich_confidence,
            po.program_name      AS origin_program_name,
            po.enabling_bill     AS origin_enabling_bill,
            po.enabling_bill_url AS origin_enabling_bill_url,
            po.public_law        AS origin_public_law,
            po.public_law_url    AS origin_public_law_url,
            po.enacted_year      AS origin_enacted_year,
            po.sponsor           AS origin_sponsor,
            po.sponsor_url       AS origin_sponsor_url,
            po.cosponsors_count  AS origin_cosponsors_count,
            po.cosponsors_url    AS origin_cosponsors_url,
            po.details           AS origin_details,
            po.source_api        AS origin_source_api
     FROM treasury.budget_categories bc
     JOIN treasury.budgets b ON b.id = bc.budget_id
     LEFT JOIN treasury.budget_categories bc_parent ON bc_parent.id = bc.parent_id
     -- Municipality-specific enrichment (composite key for subcategories: "parent|name")
     LEFT JOIN treasury.category_enrichment e_city
       ON e_city.name_key = CASE
            WHEN bc.parent_id IS NOT NULL THEN LOWER(TRIM(bc_parent.name)) || '|' || LOWER(TRIM(bc.name))
            ELSE LOWER(TRIM(bc.name))
          END
      AND e_city.municipality_id = b.municipality_id
     -- Universal enrichment fallback (simple name key only, for top-level)
     LEFT JOIN treasury.category_enrichment e_univ
       ON e_univ.name_key = LOWER(TRIM(bc.name))
      AND e_univ.municipality_id IS NULL
     -- Program origins (federal Tier 2 pilot): same composite-key convention,
     -- always municipality-scoped (no universal fallback by design)
     LEFT JOIN treasury.program_details po
       ON po.name_key = CASE
            WHEN bc.parent_id IS NOT NULL THEN LOWER(TRIM(bc_parent.name)) || '|' || LOWER(TRIM(bc.name))
            ELSE LOWER(TRIM(bc.name))
          END
      AND po.municipality_id = b.municipality_id
     WHERE bc.budget_id = $1
     ORDER BY bc.depth, bc.sort_order`,
    [id]
  );

  // Fetch all line items for this budget in one query
  const { rows: lineItemRows } = await pool.query<LineItemRow>(
    `SELECT id, category_id, description, approved_amount, actual_amount,
            base_pay, benefits, overtime, other, start_date, vendor, date,
            payment_method, invoice_number, fund, expense_category
     FROM treasury.budget_line_items
     WHERE category_id IN (
       SELECT id FROM treasury.budget_categories WHERE budget_id = $1
     )`,
    [id]
  );

  // Group line items by category_id
  const lineItemsByCategory = new Map<string, typeof lineItemRows>();
  for (const li of lineItemRows) {
    const arr = lineItemsByCategory.get(li.category_id) ?? [];
    arr.push(li);
    lineItemsByCategory.set(li.category_id, arr);
  }

  // Build nested tree
  const nodeMap = new Map<string, NestedCategory & { _id: string; _parentId: string | null }>();
  const childrenMap = new Map<string, string[]>();
  const rootIds: string[] = [];

  for (const row of categoryRows) {
    const catLineItems = lineItemsByCategory.get(row.id);
    const node = {
      _id: row.id,
      _parentId: row.parent_id,
      name: row.name,
      amount: Number(row.amount),
      actualAmount: row.actual_amount !== null ? Number(row.actual_amount) : 0,
      percentage: row.percentage !== null ? Number(row.percentage) : 0,
      color: row.color ?? '',
      description: row.description ?? undefined,
      whyMatters: row.why_matters ?? undefined,
      historicalChange: row.historical_change !== null ? Number(row.historical_change) : null,
      items: row.item_count !== null ? Number(row.item_count) : 0,
      linkKey: row.link_key ?? undefined,
      enrichment: row.enrich_plain_name ? {
        plainName: row.enrich_plain_name,
        shortDescription: row.enrich_short_description ?? '',
        description: row.enrich_description ?? '',
        tags: row.enrich_tags ?? [],
        source: row.enrich_source ?? 'ai',
        sourceLabel: row.enrich_source_label,
        sourceUrl: row.enrich_source_url,
        confidence: row.enrich_confidence ?? 'medium',
      } : null,
      programOrigins: row.origin_program_name ? {
        programName: row.origin_program_name,
        enablingBill: row.origin_enabling_bill,
        enablingBillUrl: row.origin_enabling_bill_url,
        publicLaw: row.origin_public_law,
        publicLawUrl: row.origin_public_law_url,
        enactedYear: row.origin_enacted_year !== null ? Number(row.origin_enacted_year) : null,
        sponsor: row.origin_sponsor,
        sponsorUrl: row.origin_sponsor_url,
        cosponsorsCount: row.origin_cosponsors_count !== null ? Number(row.origin_cosponsors_count) : null,
        cosponsorsUrl: row.origin_cosponsors_url,
        details: row.origin_details,
        sourceApi: row.origin_source_api ?? '',
      } : null,
      subcategories: [] as NestedCategory[],
      lineItems: catLineItems?.map(li => ({
        description: li.description,
        // ⚠⚠ NULL SURVIVES AS NULL. These two coerced to 0 while every
        // neighbouring nullable field below preserved null -- and the write
        // path stores `data.approvedAmount ?? null`, and the route schema
        // declares both `.optional().nullable()`. The schema, the writer and
        // the validator all agreed NULL was legal; this reader was the only
        // place that disagreed, and it is what manufactured the $0 budget.
        //
        // ⚠ A REAL ZERO IS STILL 0. `Number('0')` is 0 and stays 0 -- a source
        // that genuinely budgeted nothing for a line must keep saying so, or
        // this trades one wrong answer for another.
        //
        // ⚠ The symptom was seen before and had a DIFFERENT cause:
        // buildBudgetTree once had `a`/`aa` inverted, leaving approved_amount
        // NULL for San Francisco's 19,299 items. That was a bug, fixed by
        // populating the column. Washington's NULLs are the fact, not a bug.
        // Preserving NULL is what tells the two apart.
        approvedAmount: li.approved_amount !== null ? Number(li.approved_amount) : null,
        actualAmount: li.actual_amount !== null ? Number(li.actual_amount) : null,
        basePay: li.base_pay !== null ? Number(li.base_pay) : null,
        benefits: li.benefits !== null ? Number(li.benefits) : null,
        overtime: li.overtime !== null ? Number(li.overtime) : null,
        other: li.other !== null ? Number(li.other) : null,
        startDate: li.start_date,
        vendor: li.vendor,
        date: li.date,
        paymentMethod: li.payment_method,
        invoiceNumber: li.invoice_number,
        fund: li.fund,
        expenseCategory: li.expense_category,
      })),
    };
    nodeMap.set(row.id, node);

    if (row.parent_id === null) {
      rootIds.push(row.id);
    } else {
      const siblings = childrenMap.get(row.parent_id) ?? [];
      siblings.push(row.id);
      childrenMap.set(row.parent_id, siblings);
    }
  }

  // Recursive tree builder
  function buildTree(id: string): NestedCategory {
    const node = nodeMap.get(id)!;
    const childIds = childrenMap.get(id) ?? [];
    const subcategories = childIds.map(buildTree);
    const result: NestedCategory = {
      name: node.name,
      amount: node.amount,
      actualAmount: node.actualAmount,
      percentage: node.percentage,
      color: node.color,
      items: node.items,
    };
    if (node.description) result.description = node.description;
    if (node.whyMatters) result.whyMatters = node.whyMatters;
    if (node.historicalChange !== null) result.historicalChange = node.historicalChange;
    if (node.linkKey) result.linkKey = node.linkKey;
    if (node.enrichment) result.enrichment = node.enrichment;
    if (node.programOrigins) result.programOrigins = node.programOrigins;
    if (subcategories.length > 0) result.subcategories = subcategories;
    if (node.lineItems && node.lineItems.length > 0) result.lineItems = node.lineItems;
    return result;
  }

  return {
    ...budget,
    categories: rootIds.map(buildTree),
  };
}

/**
 * Fetch all line items for a budget (via budget_categories join).
 */
export async function getLineItemsByBudgetId(
  budgetId: string
): Promise<TreasuryBudgetLineItem[]> {
  const { rows } = await pool.query<LineItemRow>(
    `SELECT id, category_id, description, approved_amount, actual_amount,
            base_pay, benefits, overtime, other, start_date, vendor, date,
            payment_method, invoice_number, fund, expense_category
     FROM treasury.budget_line_items
     WHERE category_id IN (
       SELECT id FROM treasury.budget_categories WHERE budget_id = $1
     )`,
    [budgetId]
  );
  return rows.map(mapLineItem);
}

/**
 * Fetch linked transactions for a single category in a budget by link_key prefix.
 * Uses prefix matching so "fire" matches "fire|main|general|supplies" etc.
 * Returns a LinkedTransactionSummary with top vendors and a preview of transactions.
 */
export async function getLinkedTransactions(
  budgetId: string,
  linkKey: string,
  limit: number = 20
): Promise<LinkedTransactionSummary | null> {
  // Match transactions using a 3-tier strategy:
  // 1. Exact link_key prefix match (same data source format)
  // 2. department_aliases table lookup (Gateway→Socrata name mapping)
  // 3. No match → return null

  // Resolve the municipality_id for alias lookups
  const { rows: budgetRows } = await pool.query(
    `SELECT municipality_id FROM treasury.budgets WHERE id = $1`, [budgetId]
  );
  const municipalityId = budgetRows[0]?.municipality_id;

  // Extract the department segment from the category link_key.
  // For pipe-delimited keys like "general|police department (town marshall)|personal services",
  // the last segment is the most specific; the second segment is the department.
  const segments = linkKey.split('|');
  const deptSegment = segments.length >= 2 ? segments[1] : segments[0];

  // Try to resolve via alias table first (most reliable for cross-source matching)
  let txDeptName: string | null = null;
  if (municipalityId) {
    const { rows: aliasRows } = await pool.query(
      `SELECT transaction_name FROM treasury.department_aliases
       WHERE municipality_id = $1 AND budget_name = $2`,
      [municipalityId, deptSegment]
    );
    if (aliasRows.length > 0) {
      txDeptName = aliasRows[0].transaction_name;
    }
  }

  // Build WHERE clause
  let matchWhere: string;
  let matchParams: (string | number)[];

  if (txDeptName) {
    // Alias-based match: match transactions where first segment = alias transaction_name
    // and optionally filter deeper segments for more specific categories
    if (segments.length > 2) {
      // Deep category (e.g. fund|dept|class) — match dept + expense_category
      // Use ILIKE substring match because Gateway classes like "Services and Charges"
      // map to checkbook categories like "Other Services and Charges"
      const classSegment = segments[segments.length - 1];
      matchWhere = `t.budget_id = $1 AND SPLIT_PART(LOWER(t.link_key), '|', 1) = $2
        AND LOWER(t.expense_category) ILIKE '%' || $3 || '%'`;
      matchParams = [budgetId, txDeptName, classSegment];
    } else {
      // Department-level — match all transactions for this department
      matchWhere = `t.budget_id = $1 AND SPLIT_PART(LOWER(t.link_key), '|', 1) = $2`;
      matchParams = [budgetId, txDeptName];
    }
  } else {
    // No alias — match exact link_key or any child key (pipe-delimited prefix)
    // Use explicit LIKE rather than a range bound to avoid capturing keys with
    // characters above '|' (ASCII 124) such as '}' (125) or '~' (126).
    matchWhere = `t.budget_id = $1 AND (LOWER(t.link_key) = $2 OR LOWER(t.link_key) LIKE $2 || '|%')`;
    matchParams = [budgetId, linkKey.toLowerCase()];
  }

  // Run all three queries inside a single READ COMMITTED snapshot transaction so
  // that summary.transaction_count, the top-vendors list, and the preview rows
  // are all computed against the same point-in-time view of the table. Without
  // the transaction a concurrent INSERT/DELETE between queries could produce a
  // count that disagrees with the rows actually returned (confusing "Showing 20
  // of 0 transactions" UI) or a wrong hasMore value.
  const client = await pool.connect();
  let summaryRows: Array<{ transaction_count: number; total_amount: string; vendor_count: number }>;
  let vendorRows: Array<{ name: string; amount: string; count: number }>;
  let txRows: TransactionRow[];
  try {
    await client.query('BEGIN');

    // Count + aggregate
    const summaryResult = await client.query(
      `SELECT
         COUNT(*)::int AS transaction_count,
         COALESCE(SUM(t.amount), 0) AS total_amount,
         COUNT(DISTINCT t.vendor_id)::int AS vendor_count
       FROM treasury.transactions t
       WHERE ${matchWhere}`,
      matchParams
    );
    summaryRows = summaryResult.rows;

    const summary = summaryRows[0];
    if (!summary || summary.transaction_count === 0) {
      await client.query('COMMIT');
      return null;
    }

    // Top 5 vendors by total amount
    const vendorResult = await client.query(
      `SELECT v.name, SUM(t.amount) AS amount, COUNT(*)::int AS count
       FROM treasury.transactions t
       JOIN treasury.vendors v ON v.id = t.vendor_id
       WHERE ${matchWhere}
       GROUP BY v.name
       ORDER BY SUM(t.amount) DESC
       LIMIT 5`,
      matchParams
    );
    vendorRows = vendorResult.rows;

    // Preview transactions (most recent first)
    const txResult = await client.query<TransactionRow>(
      `SELECT t.amount, t.description, t.payment_date, t.payment_method,
              t.invoice_number, t.fund, t.expense_category,
              v.name AS vendor_name
       FROM treasury.transactions t
       LEFT JOIN treasury.vendors v ON v.id = t.vendor_id
       WHERE ${matchWhere}
       ORDER BY t.payment_date DESC
       LIMIT $${matchParams.length + 1}`,
      [...matchParams, limit]
    );
    txRows = txResult.rows;

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  const summary = summaryRows[0];

  return {
    totalAmount: Number(summary.total_amount),
    transactionCount: summary.transaction_count,
    vendorCount: summary.vendor_count,
    topVendors: vendorRows.map(r => ({
      name: r.name,
      amount: Number(r.amount),
      count: r.count,
    })),
    transactions: txRows.map(tx => ({
      description: tx.description || 'No description',
      amount: Number(tx.amount) || 0,
      vendor: tx.vendor_name || 'Unknown',
      date: tx.payment_date || '',
      paymentMethod: tx.payment_method,
      invoiceNumber: tx.invoice_number,
      fund: tx.fund || '',
      expenseCategory: tx.expense_category || '',
    })),
    hasMore: summary.transaction_count > limit,
  };
}

// ---------------------------------------------------------------------------
// Search
// ---------------------------------------------------------------------------

export interface SearchResult {
  categoryId: string;
  budgetId: string;
  categoryName: string;
  plainName: string;
  shortDescription: string;
  amount: number;
  percentage: number;
  datasetType: string;
  fiscalYear: number;
  cityName: string;
  cityState: string;
  tags: string[];
  source: string;
  confidence: string;
}

/**
 * Search budget categories by keyword across enriched names and descriptions.
 * Optionally scoped to a specific city and/or fiscal year.
 */
export async function searchCategories(
  query: string,
  cityId?: string,
  fiscalYear?: number,
  limit: number = 20
): Promise<SearchResult[]> {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return [];

  // Build a LIKE condition for each term against name_key, plain_name, description, tags
  const conditions = terms.map(
    (_, i) => `(
      LOWER(bc.name) LIKE $${i + 1}
      OR LOWER(COALESCE(e_city.plain_name, e_univ.plain_name, '')) LIKE $${i + 1}
      OR LOWER(COALESCE(e_city.short_description, e_univ.short_description, '')) LIKE $${i + 1}
      OR LOWER(COALESCE(e_city.description, e_univ.description, '')) LIKE $${i + 1}
      OR EXISTS (
        SELECT 1 FROM unnest(COALESCE(e_city.tags, e_univ.tags, '{}')) tag
        WHERE LOWER(tag) LIKE $${i + 1}
      )
    )`
  );
  const likeParams = terms.map(t => `%${t}%`);

  let paramOffset = terms.length;
  const extraConditions: string[] = [];
  const extraParams: (string | number)[] = [];

  if (cityId) {
    paramOffset++;
    extraConditions.push(`m.id = $${paramOffset}`);
    extraParams.push(cityId);
  }
  if (fiscalYear) {
    paramOffset++;
    extraConditions.push(`b.fiscal_year = $${paramOffset}`);
    extraParams.push(fiscalYear);
  }

  paramOffset++;
  const limitParam = `$${paramOffset}`;
  extraParams.push(limit);

  const whereClause = [
    `bc.parent_id IS NULL`, // top-level categories only
    ...conditions,
    ...extraConditions,
  ].join(' AND ');

  const sql = `
    SELECT
      bc.id AS category_id,
      bc.budget_id,
      bc.name AS category_name,
      COALESCE(e_city.plain_name, e_univ.plain_name, bc.name) AS plain_name,
      COALESCE(e_city.short_description, e_univ.short_description, '') AS short_description,
      bc.amount,
      bc.percentage,
      b.dataset_type,
      b.fiscal_year,
      m.name AS city_name,
      m.state AS city_state,
      COALESCE(e_city.tags, e_univ.tags, '{}') AS tags,
      COALESCE(e_city.source, e_univ.source, 'unknown') AS source,
      COALESCE(e_city.confidence, e_univ.confidence, 'low') AS confidence
    FROM treasury.budget_categories bc
    JOIN treasury.budgets b ON b.id = bc.budget_id
    JOIN treasury.municipalities m ON m.id = b.municipality_id
    LEFT JOIN treasury.category_enrichment e_city
      ON e_city.name_key = LOWER(TRIM(bc.name))
     AND e_city.municipality_id = m.id
    LEFT JOIN treasury.category_enrichment e_univ
      ON e_univ.name_key = LOWER(TRIM(bc.name))
     AND e_univ.municipality_id IS NULL
    WHERE ${whereClause}
    ORDER BY bc.amount DESC
    LIMIT ${limitParam}
  `;

  const { rows } = await pool.query(sql, [...likeParams, ...extraParams]);

  return rows.map(r => ({
    categoryId: r.category_id,
    budgetId: r.budget_id,
    categoryName: r.category_name,
    plainName: r.plain_name,
    shortDescription: r.short_description,
    amount: Number(r.amount),
    percentage: r.percentage !== null ? Number(r.percentage) : 0,
    datasetType: r.dataset_type,
    fiscalYear: Number(r.fiscal_year),
    cityName: r.city_name,
    cityState: r.city_state,
    tags: r.tags ?? [],
    source: r.source,
    confidence: r.confidence,
  }));
}

// ---------------------------------------------------------------------------
// Enrichment queue
// ---------------------------------------------------------------------------

export interface EnrichmentQueueStatus {
  pending: number;
  processing: number;
  done: number;
  failed: number;
  skipped: number;
}

/**
 * Returns a count breakdown of the enrichment_queue by status.
 */
export async function getEnrichmentQueueStatus(): Promise<EnrichmentQueueStatus> {
  const { rows } = await pool.query<{ status: string; count: string }>(
    `SELECT status, COUNT(*)::int AS count
     FROM treasury.enrichment_queue
     GROUP BY status`
  );

  const counts: Record<string, number> = {
    pending: 0,
    processing: 0,
    done: 0,
    failed: 0,
    skipped: 0,
  };

  for (const row of rows) {
    if (row.status in counts) {
      counts[row.status] = Number(row.count);
    }
  }

  return counts as unknown as EnrichmentQueueStatus;
}

// ---------------------------------------------------------------------------
// Admin write functions
// ---------------------------------------------------------------------------

/**
 * Create a new city.
 */
export async function createCity(data: {
  name: string;
  state: string;
  population?: number | null;
  entityType?: string | null;
}): Promise<TreasuryCity> {
  // Resolve the TIGER geo_id at insert time so the row links to the geofence
  // backbone (coverage join) without a later backfill. Null for unmappable types.
  const geoId = await resolveTreasuryGeoId(data.name, data.state, data.entityType ?? null);
  const { rows } = await pool.query<CityRow>(
    `INSERT INTO treasury.municipalities (name, state, population, entity_type, geo_id)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, name, state, entity_type, population, hero_image_url, created_at, updated_at`,
    [data.name, data.state, data.population ?? null, data.entityType ?? null, geoId]
  );
  return mapCity(rows[0]);
}

/**
 * Create a new budget for a city.
 */
export async function createBudget(data: {
  cityId: string;
  fiscalYear: number;
  datasetType: string;
  totalBudget: number;
  dataSource?: string | null;
  hierarchy?: string[] | null;
}): Promise<TreasuryBudget> {
  const { rows } = await pool.query<BudgetRow>(
    `INSERT INTO treasury.budgets (municipality_id, fiscal_year, dataset_type, total_budget, data_source, hierarchy)
     VALUES ($1, $2, $3, $4, $5, $6)
     -- ⚠⚠ RETURN EVERY COLUMN mapBudget() READS. This list named no provenance
     -- axis at all, so a created budget answered with fund_scope, basis,
     -- reporting_entity, derivation, audit_grade, accounting_basis and
     -- transcription all undefined, while the row just written carried every
     -- one of those NOT NULL defaults. undefined is not "unknown": "unknown"
     -- is a claim the row makes (nobody looked); a missing key says nothing.
     --
     -- ⚠ data_source_info stays null here, and that is correct: it is built
     -- from LEFT JOINs onto source_registry and data_sources, which an
     -- INSERT cannot see from its own RETURNING clause. The citation appears
     -- when the budget is read back, rather than being guessed from columns
     -- nobody joined.
     RETURNING id, municipality_id, fiscal_year, dataset_type, period_label, total_budget,
               fund_scope, basis, reporting_entity, derivation, audit_grade, accounting_basis,
               transcription, data_source, source_url, source_date,
               hierarchy, generated_at, created_at, updated_at`,
    [data.cityId, data.fiscalYear, data.datasetType, data.totalBudget, data.dataSource ?? null, data.hierarchy ?? null]
  );
  return mapBudget(rows[0]);
}

/**
 * Create a budget category.
 */
export async function createBudgetCategory(
  budgetId: string,
  data: {
    parentId?: string | null;
    name: string;
    amount: number;
    percentage?: number | null;
    color?: string | null;
    description?: string | null;
    whyMatters?: string | null;
    historicalChange?: number | null;
    itemCount?: number | null;
    sortOrder?: number | null;
    depth?: number | null;
    linkKey?: string | null;
  }
): Promise<TreasuryBudgetCategory> {
  const { rows } = await pool.query<CategoryRow>(
    `INSERT INTO treasury.budget_categories
       (budget_id, parent_id, name, amount, percentage, color, description,
        why_matters, historical_change, item_count, sort_order, depth, link_key)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
     RETURNING id, budget_id, parent_id, name, amount, percentage, color,
               description, why_matters, historical_change, item_count, sort_order, depth, link_key`,
    [
      budgetId,
      data.parentId ?? null,
      data.name,
      data.amount,
      data.percentage ?? null,
      data.color ?? null,
      data.description ?? null,
      data.whyMatters ?? null,
      data.historicalChange ?? null,
      data.itemCount ?? null,
      data.sortOrder ?? null,
      data.depth ?? null,
      data.linkKey ?? null,
    ]
  );
  return mapCategory(rows[0]);
}

/**
 * Create a budget line item under a category.
 */
export async function createBudgetLineItem(
  categoryId: string,
  data: {
    description: string;
    approvedAmount?: number | null;
    actualAmount?: number | null;
    basePay?: number | null;
    benefits?: number | null;
    overtime?: number | null;
    other?: number | null;
    startDate?: string | null;
    vendor?: string | null;
    date?: string | null;
    paymentMethod?: string | null;
    invoiceNumber?: string | null;
    fund?: string | null;
    expenseCategory?: string | null;
  }
): Promise<TreasuryBudgetLineItem> {
  const { rows } = await pool.query<LineItemRow>(
    `INSERT INTO treasury.budget_line_items
       (category_id, description, approved_amount, actual_amount, base_pay,
        benefits, overtime, other, start_date, vendor, date, payment_method,
        invoice_number, fund, expense_category)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
     RETURNING id, category_id, description, approved_amount, actual_amount,
               base_pay, benefits, overtime, other, start_date, vendor, date,
               payment_method, invoice_number, fund, expense_category`,
    [
      categoryId,
      data.description,
      data.approvedAmount ?? null,
      data.actualAmount ?? null,
      data.basePay ?? null,
      data.benefits ?? null,
      data.overtime ?? null,
      data.other ?? null,
      data.startDate ?? null,
      data.vendor ?? null,
      data.date ?? null,
      data.paymentMethod ?? null,
      data.invoiceNumber ?? null,
      data.fund ?? null,
      data.expenseCategory ?? null,
    ]
  );
  return mapLineItem(rows[0]);
}

// ── Public coverage catalog (Civic Spaces Ask 2) ─────────────────────────────

/**
 * The geoid-keyed coverage catalog served at GET /api/treasury/coverage.
 *
 * Mirrors the shape Treasury Tracker ALREADY CONSUMES from Essentials
 * (`src/utils/essentialsCoverage.ts`: generatedAt / cities / counties / states /
 * federal) so a consumer can point one matcher at either catalog. The single
 * addition is `slug`, because TT addresses entities by slug rather than geoid —
 * emitting it means no consumer ever reconstructs TT's `toSlug` and drifts.
 */
export interface CoverageRecordOut {
  label: string;
  geoids: string[];
  state: string;
  slug: string;
}
export interface CoverageStateOut { label: string; abbrev: string; slug: string }
export interface CoverageCatalogOut {
  generatedAt: string;
  cities: CoverageRecordOut[];
  counties: CoverageRecordOut[];
  states: CoverageStateOut[];
  federal: { label: string; slug: string };
}

interface CoverageRow {
  tier: 'city' | 'county' | 'state' | 'federal';
  label: string;
  state: string;
  slug: string;
  geoid: string | null;
}

/**
 * ⚠ The slug expression MUST stay byte-identical to TT's `toSlug`
 * (src/utils/entityRouting.ts):
 *
 *     `${m.name.toLowerCase().replace(/\s+/g, '-')}-${m.state.toLowerCase()}`
 *
 * Drift here is invisible — it does not throw, the link just stops resolving,
 * and before TT's #158 an unresolved slug rendered a DIFFERENT city's budget.
 */
function slugSql(nameCol: string, stateCol: string): string {
  return `lower(regexp_replace(${nameCol}, '\\s+', '-', 'g')) || '-' || lower(${stateCol})`;
}

const SLUG_SQL = slugSql('m.name', 'm.state');

let coverageCache: { at: number; value: CoverageCatalogOut } | null = null;
const COVERAGE_TTL_MS = 15 * 60 * 1000;

export async function getCoverageCatalog(): Promise<CoverageCatalogOut> {
  if (coverageCache && Date.now() - coverageCache.at < COVERAGE_TTL_MS) {
    return coverageCache.value;
  }

  // ⚠ Only entities that HAVE at least one budget: a row whose budget a reader
  // cannot open must not be advertised as coverage. And only entities with a
  // geoid — an entity we cannot key is OMITTED rather than emitted with
  // `geoids: []`, which would invite a consumer to fall back to label matching.
  // States and the federal row are exempt: they carry no geoids field / none.
  const { rows } = await pool.query<CoverageRow>(
    `SELECT
       CASE
         WHEN m.entity_type = 'county'  THEN 'county'
         WHEN m.entity_type = 'state'   THEN 'state'
         WHEN m.entity_type = 'federal' THEN 'federal'
         ELSE 'city'
       END AS tier,
       m.name AS label, m.state, ${SLUG_SQL} AS slug, m.geoid
     FROM treasury.municipalities m
     WHERE EXISTS (SELECT 1 FROM treasury.budgets b WHERE b.municipality_id = m.id)
       AND (
         m.entity_type IN ('state', 'federal')
         OR (m.geoid IS NOT NULL
             AND m.entity_type IN ('county','city','town','village','borough','municipality','township'))
       )
     ORDER BY m.state, m.name`
  );

  const cities: CoverageRecordOut[] = [];
  const counties: CoverageRecordOut[] = [];
  const states: CoverageStateOut[] = [];
  let federal = { label: 'United States', slug: 'united-states-us' };

  for (const r of rows) {
    if (r.tier === 'federal') { federal = { label: r.label, slug: r.slug }; continue; }
    if (r.tier === 'state') { states.push({ label: r.label, abbrev: r.state, slug: r.slug }); continue; }
    // geoids is an ARRAY to match the shape TT already consumes, even though TT
    // holds exactly one geoid per entity.
    const rec: CoverageRecordOut = {
      label: r.label, geoids: [r.geoid as string], state: r.state, slug: r.slug,
    };
    (r.tier === 'county' ? counties : cities).push(rec);
  }

  const value: CoverageCatalogOut = {
    generatedAt: new Date().toISOString(),
    cities, counties, states, federal,
  };
  coverageCache = { at: Date.now(), value };
  return value;
}

/** Test seam: drop the memoised catalog. */
export function __clearCoverageCache(): void { coverageCache = null; }
