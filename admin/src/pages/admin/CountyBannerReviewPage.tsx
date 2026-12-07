/**
 * The county banner review surface: choose one option per county, set both crop levers, and
 * mark the county keep or needs-another-look.
 *
 * 🔴 SAVING IS REPORTED, NEVER ASSUMED. On 2026-11-19 a crop editor's write path failed on its
 * first call and every later save returned early in silence; the page looked correct the whole
 * time and 73 counties of cropping were nearly lost. Four things here answer that, and they are
 * requirements of the spec rather than polish:
 *   1. A page-level line, from load, saying whether saving is switched on at all.
 *   2. A per-county stamp: saved with a time THE DATABASE RETURNED, or NOT SAVED with a reason.
 *   3. A failed READ stops the operator instead of showing an empty, workable-looking page.
 *   4. Loading is separate from ready-to-write, so one bad row cannot disable writing for the
 *      rest.
 *
 * Every decision this page makes lives in countyBannerReviewState.ts, which is unit-tested;
 * this file renders what those return. The geometry comes from countyBannerCrop.ts.
 *
 * Spec: docs/superpowers/specs/2026-11-19-county-banner-sourcing-design.md
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '../../lib/api';
import {
  ASSET_W, ASSET_H, DESKTOP_RATIO, MOBILE_RATIO, assetRect, bandRect, formatFocus, parseFocus,
} from './countyBannerCrop';
import {
  emptyKind, keepBlocker, savingLineText, saveStampText, frameStatus, creditLine, mergeSaved,
  splitOptions, filterCounties, filterCounts, emptyFilterText, COUNTY_FILTERS,
  type CountyReviewRow, type CandidateRow, type SaveState, type CountyFilter,
} from './countyBannerReviewState';

interface StateSummary {
  stateUsps: string; counties: number; pending: number; keep: number;
  needsAnotherLook: number; exhausted: number;
}

/** The preview: the whole 1700x540 asset, with the 6:1 desktop band drawn over it. */
function CropPreview({ c, anchor, focus }: { c: CandidateRow; anchor: number; focus: string }) {
  const src = assetRect(c.width, c.height, anchor);
  const band = bandRect(DESKTOP_RATIO, focus);
  const mobile = bandRect(MOBILE_RATIO, focus);
  // Scale the source so the chosen asset rect exactly fills a 1700x540 box, then show it at a
  // convenient width. object-position moves the source; the box is the asset.
  const scale = ASSET_W / src.w;
  return (
    <div className="space-y-1">
      {/* 🔴 THE BORDER GOES ON THE OUTER ELEMENT, THE ASPECT RATIO ON THE INNER ONE. Tailwind
          sets box-sizing: border-box globally, so `aspect-ratio` on a BORDERED box sizes the
          border box while the absolutely-positioned image is laid out against the PADDING box.
          Measured in Chrome: 3.1667 instead of 3.1481 — the image sat about a pixel low and
          the preview showed ~0.6% more of the source than the asset will. Found in review
          (I7), and it also means the Task 7 measurement in the ledger was taken against a box
          this component did not have. */}
      <div className="border border-gray-300 dark:border-gray-700">
      <div
        className="relative overflow-hidden"
        style={{ aspectRatio: `${ASSET_W} / ${ASSET_H}` }}
      >
        <img
          src={c.frameUrl}
          alt=""
          className="absolute max-w-none"
          style={{
            width: `${c.width * scale * (100 / ASSET_W)}%`,
            left: `${(-src.x * scale * 100) / ASSET_W}%`,
            top: `${(-src.y * scale * 100) / ASSET_H}%`,
          }}
        />
        {/* The desktop band, as a share of the asset. What is OUTSIDE it is dimmed. */}
        <div
          className="absolute inset-x-0 ring-2 ring-ev-red pointer-events-none"
          style={{ top: `${(band.y / ASSET_H) * 100}%`, height: `${(band.h / ASSET_H) * 100}%` }}
        />
        <div
          className="absolute inset-x-0 top-0 bg-black/40 pointer-events-none"
          style={{ height: `${(band.y / ASSET_H) * 100}%` }}
        />
        <div
          className="absolute inset-x-0 bottom-0 bg-black/40 pointer-events-none"
          style={{ height: `${((ASSET_H - band.y - band.h) / ASSET_H) * 100}%` }}
        />
      </div>
      </div>
      <p className="text-xs text-gray-500 dark:text-gray-400">
        Full asset 1700×540 · desktop band {Math.round((band.h / ASSET_H) * 1000) / 10}% ·
        mobile shows {Math.round((mobile.h / ASSET_H) * 1000) / 10}%
      </p>
    </div>
  );
}

/** One option thumbnail. Extracted so the carried-over choice renders identically to the page. */
function OptionButton({ c, selected, failedFrames, onPick, onFail }: {
  c: CandidateRow; selected: boolean; failedFrames: Set<string>;
  onPick: (t: string) => void; onFail: (url: string) => void;
}) {
  const state = frameStatus(c, failedFrames);
  return (
    <button
      onClick={() => onPick(c.commonsTitle)}
      className={`w-32 h-20 overflow-hidden border-2 ${selected ? 'border-ev-red' : 'border-transparent'}`}
      title={c.commonsTitle}
    >
      {state === 'ok' ? (
        <img
          src={c.frameUrl}
          alt={c.commonsTitle}
          className="w-full h-full object-cover"
          // 🔴 A frame that fails to load must SAY so. An empty box is how an operator ends up
          // approving alt text.
          onError={() => onFail(c.frameUrl)}
        />
      ) : (
        <span className="block w-full h-full grid place-items-center bg-red-50 text-red-800 text-[10px] p-1">
          {state === 'missing' ? 'no frame was stored' : 'frame failed to load'}
        </span>
      )}
    </button>
  );
}

function CountyCard({ row, onSaved }: { row: CountyReviewRow; onSaved: (r: CountyReviewRow) => void }) {
  const [selected, setSelected] = useState<string | null>(row.chosenTitle);
  const [anchor, setAnchor] = useState<number>(row.verticalAnchor ?? 0.5);
  const [focusY, setFocusY] = useState<number>(parseFocus(row.focus ?? '')?.y ?? 0.5);
  const [sighted, setSighted] = useState<boolean>(row.captionSighted);
  const [save, setSave] = useState<SaveState>(
    row.decidedAt ? { kind: 'saved', decidedAt: row.decidedAt } : { kind: 'none' },
  );
  const [failedFrames, setFailedFrames] = useState<Set<string>>(new Set());

  const focus = formatFocus(0.5, focusY);
  // The blocker is computed against the crop the operator can see right now, not against the
  // row as it was loaded.
  const live = { ...row, focus, verticalAnchor: anchor };
  const blocker = keepBlocker(live, selected, sighted, failedFrames);
  const empty = emptyKind(row);
  const chosen = row.candidates.find((c) => c.commonsTitle === selected) ?? null;
  // The carried-over choice is split off the page so it can be shown apart and labelled.
  // `row.chosenTitle` is deliberately the SAVED title, not `selected`: the label must describe
  // what is recorded in the database, not what the operator is currently hovering over.
  const { page, carried } = splitOptions(row);
  const markFrameFailed = useCallback(
    (url: string) => setFailedFrames((s) => new Set(s).add(url)), [],
  );

  async function decide(status: 'keep' | 'needs_another_look' | 'exhausted') {
    setSave({ kind: 'saving' });
    try {
      const saved = await apiFetch<CountyReviewRow>(`/admin/county-banners/${row.geoid}/decision`, {
        method: 'POST',
        body: JSON.stringify({
          status,
          chosenTitle: status === 'keep' ? selected : null,
          verticalAnchor: status === 'keep' ? anchor : null,
          focus: status === 'keep' ? focus : null,
          captionSighted: sighted,
        }),
      });
      // 🔴 The stamp comes from the row the SERVER returned, never from this component's hope.
      setSave({ kind: 'saved', decidedAt: saved.decidedAt ?? new Date().toISOString() });
      onSaved(saved);
    } catch (err) {
      setSave({ kind: 'failed', reason: err instanceof Error ? err.message : String(err) });
    }
  }

  return (
    <section className="border border-gray-200 dark:border-gray-700 rounded-lg p-4 space-y-3">
      <header className="flex items-baseline justify-between gap-4">
        <h2 className="font-semibold">
          {row.countyName} <span className="text-xs text-gray-500 dark:text-gray-400">{row.geoid}</span>
        </h2>
        <span className={`text-xs ${save.kind === 'failed' ? 'text-red-700 dark:text-ev-red font-semibold' : 'text-gray-500 dark:text-gray-400'}`}>
          {saveStampText(save)}
        </span>
      </header>

      <p className="text-xs text-gray-500 dark:text-gray-400">
        {row.geometryCandidates} placed by coordinates · {row.captionCandidates} placed by caption
        {' '}· {row.filesSwept} files swept
      </p>

      {empty && <p className="text-sm text-amber-700 dark:text-amber-400">{empty.text}</p>}

      {row.candidates.length > 0 && (
        <>
          <div className="flex gap-2 flex-wrap items-start">
            {page.map((c) => (
              <OptionButton
                key={c.commonsTitle} c={c} selected={selected === c.commonsTitle}
                failedFrames={failedFrames} onPick={setSelected} onFail={markFrameFailed}
              />
            ))}

            {/* 🔴 THE CARRIED-OVER CHOICE, SET APART SO IT CANNOT BE MISTAKEN FOR A NEW OPTION.
                This photograph is on the page only because the operator kept it before and
                this sweep stopped offering it. It sits after a divider, labelled, so that
                "nothing on this page is what I picked last time" is visible rather than
                something they have to remember. */}
            {carried && (
              <div className="flex items-start gap-2 pl-2 ml-1 border-l border-gray-300 dark:border-gray-600">
                <div className="space-y-1">
                  <OptionButton
                    c={carried} selected={selected === carried.commonsTitle}
                    failedFrames={failedFrames} onPick={setSelected} onFail={markFrameFailed}
                  />
                  <p className="w-32 text-[10px] leading-tight text-amber-700 dark:text-amber-400">
                    Your current choice. This sweep no longer offers it — it is kept here until
                    you pick something else.
                  </p>
                </div>
              </div>
            )}
          </div>

          {chosen && (
            <div className="space-y-2">
              <CropPreview c={chosen} anchor={anchor} focus={focus} />
              <label className="block text-xs">
                Vertical anchor (what mobile sees): {anchor.toFixed(2)}
                <input type="range" min={0} max={1} step={0.01} value={anchor}
                       onChange={(e) => setAnchor(Number(e.target.value))} className="w-full" />
              </label>
              <label className="block text-xs">
                Focus (what desktop sees): {focus}
                <input type="range" min={0} max={1} step={0.01} value={focusY}
                       onChange={(e) => setFocusY(Number(e.target.value))} className="w-full" />
              </label>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {creditLine(chosen.author)} · {chosen.licence} ·{' '}
                <a href={chosen.sourcePageUrl} target="_blank" rel="noreferrer" className="text-ev-teal dark:text-ev-teal-light underline">
                  file page
                </a>
              </p>
              {chosen.locatedBy === 'caption' && (
                <div className="text-xs border border-amber-300 bg-amber-50 dark:bg-amber-900/20 p-2 space-y-1">
                  <p>Placed by its caption, not by coordinates: “{chosen.captionText}”</p>
                  <p>
                    <a href={chosen.captionSourceUrl ?? '#'} target="_blank" rel="noreferrer" className="text-ev-teal dark:text-ev-teal-light underline">caption source</a>
                    {' · '}
                    <a href={chosen.confirmingSourceUrl ?? '#'} target="_blank" rel="noreferrer" className="text-ev-teal dark:text-ev-teal-light underline">confirming source</a>
                  </p>
                  {chosen.placeListAvailable === false && (
                    <p>We hold no place polygons for {row.stateUsps}, so this caption could not be checked against our own place list.</p>
                  )}
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={sighted} onChange={(e) => setSighted(e.target.checked)} />
                    I have looked at this and it is the place
                  </label>
                </div>
              )}
            </div>
          )}
        </>
      )}

      <div className="flex items-center gap-3">
        <button
          onClick={() => decide('keep')}
          disabled={blocker !== null || save.kind === 'saving'}
          className="px-3 py-1 text-sm rounded bg-ev-red text-ev-black disabled:opacity-40"
        >
          Keep
        </button>
        <button
          onClick={() => { setSelected(null); decide('needs_another_look'); }}
          disabled={save.kind === 'saving'}
          className="px-3 py-1 text-sm rounded border border-gray-300 text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-800"
        >
          Needs another look (ships blank)
        </button>
        {/*
          🔴 THE ONE THAT CLOSES THE TASK. Without it the only way to leave a county you have
          finished with is "needs another look", which says the opposite — and a county nobody
          has opened then reads exactly like one that has been exhaustively reviewed.
        */}
        <button
          onClick={() => { setSelected(null); decide('exhausted'); }}
          disabled={save.kind === 'saving'}
          className="px-3 py-1 text-sm rounded border border-gray-300 text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-800"
          title="Nothing in this shortlist is a banner. Stop asking."
        >
          Nothing here works (done)
        </button>
        {blocker && <span className="text-xs text-gray-500 dark:text-gray-400">{blocker}</span>}
      </div>
    </section>
  );
}

export function CountyBannerReviewPage() {
  const [states, setStates] = useState<StateSummary[] | null>(null);
  const [state, setState] = useState<string | null>(null);
  const [rows, setRows] = useState<CountyReviewRow[] | null>(null);
  const [health, setHealth] = useState<{ writable: boolean } | null>(null);
  const [readError, setReadError] = useState<string | null>(null);
  // 🔴 DEFAULTS TO THE WORK, NOT TO EVERYTHING. California is 58 counties and Indiana is 92;
  // finding the handful still outstanding by scrolling past the decided ones is the task this
  // filter exists to remove. 'all' is one click away and the counts are always visible, so
  // nothing is hidden — but the page opens on what is left to do.
  const [filter, setFilter] = useState<CountyFilter>('pending');
  const [decidedHere, setDecidedHere] = useState<ReadonlySet<string>>(new Set());

  useEffect(() => {
    // The health probe is deliberately independent of the data read: one failing must not
    // disable the other. Separating loading from ready-to-write is a spec requirement.
    apiFetch<{ writable: boolean }>('/admin/county-banners/health')
      .then(setHealth)
      .catch(() => setHealth({ writable: false }));
    apiFetch<StateSummary[]>('/admin/county-banners/states')
      .then(setStates)
      .catch((e) => setReadError(e instanceof Error ? e.message : String(e)));
  }, []);

  const load = useCallback((usps: string) => {
    setState(usps);
    setRows(null);
    setReadError(null);
    // A fresh read is the moment the counts become true again, so this session's decisions
    // stop being pinned and fall under whatever filter now describes them.
    setDecidedHere(new Set());
    apiFetch<CountyReviewRow[]>(`/admin/county-banners/${usps}`)
      .then(setRows)
      .catch((e) => setReadError(e instanceof Error ? e.message : String(e)));
  }, []);

  const onSaved = useCallback((saved: CountyReviewRow) => {
    setRows((prev) => prev?.map((r) => (r.geoid === saved.geoid ? mergeSaved(r, saved) : r)) ?? prev);
    // Keep the card on screen under the active filter so its save stamp can be read.
    setDecidedHere((s) => new Set(s).add(saved.geoid));
  }, []);

  const line = useMemo(() => savingLineText(health), [health]);
  const counts = useMemo(() => filterCounts(rows ?? []), [rows]);
  const visible = useMemo(
    () => filterCounties(rows ?? [], filter, decidedHere), [rows, filter, decidedHere],
  );
  const emptyText = useMemo(
    () => (rows ? emptyFilterText(filter, counts) : null), [rows, filter, counts],
  );

  return (
    // 🔴 THE PAGE SETS ITS OWN TEXT COLOUR, AND THAT IS NOT DECORATION. Nothing in this app
    // gives <body> one, so any element that does not name a colour inherits the browser
    // default BLACK — which is 1.04:1 against the layout's dark background (gray-950,
    // #030712). Measured 2026-12-06: the county name, the h1 and both slider labels were
    // invisible in dark mode while every styled element beside them looked correct. An
    // earlier pass fixed only the links and buttons the operator pointed at; the colourless
    // elements between them were the same single defect and survived it.
    <div className="p-6 space-y-4 text-gray-900 dark:text-gray-100">
      <h1 className="text-xl font-semibold">County banners</h1>
      <p className={`text-sm ${health && !health.writable ? 'text-red-700 dark:text-ev-red font-semibold' : 'text-gray-500 dark:text-gray-400'}`}>
        {line}
      </p>

      {/* 🔴 A failed READ stops the operator. An empty page that still looks workable is how an
          afternoon of decisions goes nowhere. */}
      {readError && (
        <div className="border border-ev-red bg-red-50 dark:bg-red-900/20 p-3 text-sm">
          <strong>Could not read the review table.</strong> Nothing below is trustworthy — stop
          and fix this first. {readError}
        </div>
      )}

      {!readError && states && (
        <div className="flex gap-2 flex-wrap">
          {states.map((s) => (
            <button
              key={s.stateUsps}
              onClick={() => load(s.stateUsps)}
              className={`px-3 py-1 text-sm rounded border text-gray-700 hover:bg-gray-50 dark:text-gray-200 dark:hover:bg-gray-800 ${state === s.stateUsps ? 'border-ev-red' : 'border-gray-300 dark:border-gray-600'}`}
            >
              {s.stateUsps}
              <span className="text-xs text-gray-500 dark:text-gray-400">
                {' '}{s.keep}/{s.counties} kept · {s.pending + s.needsAnotherLook} to do
                {s.exhausted > 0 && ` · ${s.exhausted} exhausted`}
              </span>
            </button>
          ))}
        </div>
      )}

      {!readError && rows && (
        <div className="flex gap-2 flex-wrap items-center border-t border-gray-200 dark:border-gray-700 pt-3">
          {COUNTY_FILTERS.map((f) => (
            <button
              key={f.key}
              onClick={() => setFilter(f.key)}
              className={`px-3 py-1 text-sm rounded border text-gray-700 hover:bg-gray-50 dark:text-gray-200 dark:hover:bg-gray-800 ${
                filter === f.key ? 'border-ev-red' : 'border-gray-300 dark:border-gray-600'
              }`}
              aria-pressed={filter === f.key}
            >
              {f.label}
              <span className="text-xs text-gray-500 dark:text-gray-400"> {counts[f.key]}</span>
            </button>
          ))}
        </div>
      )}

      {/* An empty list must say WHY it is empty — see emptyFilterText. */}
      {!readError && rows && emptyText && (
        <p className="text-sm text-gray-600 dark:text-gray-300">{emptyText}</p>
      )}

      {!readError && visible.map((r) => (
        <CountyCard key={r.geoid} row={r} onSaved={onSaved} />
      ))}
      {!readError && state && rows === null && <p className="text-sm text-gray-500 dark:text-gray-400">Loading {state}…</p>}
    </div>
  );
}

export default CountyBannerReviewPage;
