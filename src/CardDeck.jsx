import React, { useEffect, useMemo, useRef, useState } from "react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";

/** =============== Styles (no Tailwind) =============== */
const S = {
  wrap: { width: "100%", maxWidth: 1100, margin: "0 auto", padding: 16, fontFamily: "ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial", color: "#0f172a" },
  card: { background: "#fff", borderRadius: 16, boxShadow: "0 6px 20px rgba(2,6,23,0.08)", padding: 16 },
  h2: { margin: 0, fontSize: 22, fontWeight: 700 },
  row: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" },
  col: { display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" },
  label: { fontSize: 14, color: "#475569" },
  inputNum: { width: 110, padding: "6px 8px", borderRadius: 10, border: "1px solid #e2e8f0" },
  text: { padding: "6px 8px", borderRadius: 10, border: "1px solid #e2e8f0" },
  select: { padding: "6px 8px", borderRadius: 10, border: "1px solid #e2e8f0", background: "#fff" },
  btn: { padding: "8px 14px", borderRadius: 12, border: "1px solid #e2e8f0", background: "#f8fafc", cursor: "pointer" },
  btnPrimary: { padding: "8px 14px", borderRadius: 12, border: 0, background: "#0284c7", color: "#fff", cursor: "pointer" },
  grid: { display: "grid", gridTemplateColumns: "minmax(0,1fr) 370px", gap: 16, marginTop: 16, alignItems: "start" },
  stage: { minHeight: 260, border: "1px solid #e2e8f0", borderRadius: 12, background: "#f8fafc", padding: 16 },
  flexBetween: { display: "flex", alignItems: "center", justifyContent: "space-between" },
  bigCard: { width: 160, height: 220, borderRadius: 14, border: "1px solid #e2e8f0", background: "#fff", boxShadow: "0 10px 24px rgba(2,6,23,0.10)", display: "grid", gridTemplateRows: "auto 1fr auto", padding: 10 },
  rank: { fontSize: 24, fontWeight: 800, lineHeight: "20px" },
  suit: { fontSize: 28, lineHeight: "24px" },
  center: { display: "grid", placeItems: "center", fontSize: 36, fontWeight: 900 },
  red: { color: "#dc2626" },
  black: { color: "#111827" },
  gridCards: { display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(70px,1fr))", gap: 10, marginTop: 14 },
  tinyCard: { height: 90, borderRadius: 10, border: "1px solid #e2e8f0", background: "#fff", display: "grid", gridTemplateRows: "auto 1fr auto", padding: 6, boxShadow: "0 6px 16px rgba(2,6,23,0.06)" },
  chip: { display: "inline-block", padding: "2px 8px", borderRadius: 999, background: "#eef2ff", color: "#3730a3", fontSize: 12, border: "1px solid #e4e4ff" },
  mono: { fontFamily: "ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,'Liberation Mono','Courier New',monospace", fontSize: 13, color: "#0f172a" },
  tabs: { display: "flex", border: "1px solid #e2e8f0", borderRadius: 10, overflow: "hidden" },
  tab: (active) => ({ padding: "6px 10px", cursor: "pointer", background: active ? "#0284c7" : "#fff", color: active ? "#fff" : "#0f172a", borderRight: "1px solid #e2e8f0" }),
};

/** =============== Utilities =============== */
const RANKS = ["A","2","3","4","5","6","7","8","9","10","J","Q","K"];
const SUITS = [
  { k:"S", sym:"♠", color:"black" },
  { k:"H", sym:"♥", color:"red" },
  { k:"D", sym:"♦", color:"red" },
  { k:"C", sym:"♣", color:"black" },
];

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// simple string→u32 hash so users can type any seed
function hashStringToU32(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function buildDeck({ decks=1, jokers=false }) {
  const out = [];
  for (let d = 0; d < decks; d++) {
    for (const s of SUITS) {
      for (const r of RANKS) {
        out.push({ r, s: s.k, code: `${r}${s.k}`, color: s.color, sym: s.sym });
      }
    }
    if (jokers) {
      // two jokers per deck
      out.push({ r:"Joker", s:"R", code:`JR${d}`, color:"red", sym:"🃏" });
      out.push({ r:"Joker", s:"B", code:`JB${d}`, color:"black", sym:"🃏" });
    }
  }
  return out;
}

/** =============== Component =============== */
export default function CardDraw() {
  // Parse hash for seed/mode on first load
  const [seedText, setSeedText] = useState(() => {
    const h = (location.hash || "").slice(1); // e.g., seed=waleyw&mode=standard
    const params = new URLSearchParams(h);
    return params.get("seed") || "waleyw";
  });
  const [mode, setMode] = useState(() => {
    const params = new URLSearchParams((location.hash || "").slice(1));
    const m = params.get("mode");
    return m === "with-replacement" ? "with-replacement" : "standard";
  });

  const [withReplacement, setWithReplacement] = useState(() => mode === "with-replacement");
  const [decks, setDecks] = useState(1);
  const [includeJokers, setIncludeJokers] = useState(false);
  const [drawN, setDrawN] = useState(1);

  // RNG + deck state
  const rngRef = useRef(() => Math.random());
  const deckRef = useRef([]);
  const discardRef = useRef([]); // for no-replacement mode
  const [lastDraw, setLastDraw] = useState([]); // array of cards
  const [history, setHistory] = useState([]);   // array of cards (flat list)

  // set RNG whenever seed changes
  useEffect(() => {
    const seed = hashStringToU32(seedText);
    rngRef.current = mulberry32(seed);
  }, [seedText]);

  // rebuild deck when settings change (or on mount)
  const rebuild = React.useCallback(() => {
    deckRef.current = buildDeck({ decks, jokers: includeJokers });
    discardRef.current = [];
    setLastDraw([]);
    setHistory([]);
  }, [decks, includeJokers]);

  useEffect(() => { rebuild(); }, [rebuild]);

  // keep URL hash in sync (so seed/mode shareable)
  useEffect(() => {
    const params = new URLSearchParams();
    params.set("seed", seedText || "");
    params.set("mode", withReplacement ? "with-replacement" : "standard");
    location.hash = params.toString();
  }, [seedText, withReplacement]);

  // draw helpers
  function drawOneFromDeck() {
    const n = deckRef.current.length;
    if (n === 0) return null;
    // Fisher–Yates pick last
    const i = Math.floor(rngRef.current() * n);
    const tmp = deckRef.current[i];
    deckRef.current[i] = deckRef.current[n - 1];
    deckRef.current[n - 1] = tmp;
    return deckRef.current.pop();
  }

  function drawOneWithReplacement() {
    const full = buildDeck({ decks, jokers: includeJokers });
    const i = Math.floor(rngRef.current() * full.length);
    return full[i];
  }

  function draw(n) {
    const count = clamp(parseInt(n || 1), 1, 52 * decks + (includeJokers ? 2 * decks : 0));
    const pulled = [];
    for (let k = 0; k < count; k++) {
      const c = withReplacement ? drawOneWithReplacement() : drawOneFromDeck();
      if (!c) break;
      pulled.push(c);
      if (!withReplacement) discardRef.current.push(c);
    }
    if (pulled.length > 0) {
      setLastDraw(pulled);
      setHistory((h) => [...pulled, ...h].slice(0, 1000));
    }
  }

  function resetShuffle() {
    rebuild();
  }

  // counts / stats
  const remaining = deckRef.current.length;
  const totalCards = 52 * decks + (includeJokers ? 2 * decks : 0);

  const histModeOptions = ["Ranks", "Suits"];
  const [histMode, setHistMode] = useState("Ranks");

  const histData = useMemo(() => {
    if (history.length === 0) return [];
    if (histMode === "Suits") {
      const counts = { S:0, H:0, D:0, C:0, R:0, B:0 };
      history.forEach(c => { counts[c.s] = (counts[c.s] || 0) + 1; });
      const map = [
        { k:"S", label:"♠ Spades" },
        { k:"H", label:"♥ Hearts" },
        { k:"D", label:"♦ Diamonds" },
        { k:"C", label:"♣ Clubs" },
        ...(includeJokers ? [{k:"R", label:"🃏 Red Joker"}, {k:"B", label:"🃏 Black Joker"}] : [])
      ];
      return map.map(m => ({ bin: m.label, count: counts[m.k] || 0 }));
    } else {
      // Ranks
      const counts = Object.fromEntries(RANKS.map(r => [r, 0]));
      if (includeJokers) counts["Joker"] = 0;
      history.forEach(c => { counts[c.r] = (counts[c.r] || 0) + 1; });
      const order = [...RANKS, ...(includeJokers ? ["Joker"] : [])];
      return order.map(r => ({ bin: r, count: counts[r] || 0 }));
    }
  }, [history, histMode, includeJokers]);

  async function copyHistory() {
    try {
      const text = history
        .slice(0, 200)
        .map((c, i) => `${i + 1}. ${c.r}${c.r==="Joker" ? "" : c.s} (${c.sym})`)
        .join("\n");
      await navigator.clipboard.writeText(text || "");
      alert("Copied recent history to clipboard.");
    } catch {
      alert("Copy failed.");
    }
  }

  // small helpers
  const suitInfo = (s) => SUITS.find(x => x.k === s) || { sym:"🃏", color: "black" };
  const isRed = (c) => c.color === "red";

  // renderers
  const renderBigCard = (c) => {
    if (!c) return <div style={{ ...S.bigCard, display: "grid", placeItems: "center" }}>—</div>;
    const color = isRed(c) ? S.red : S.black;
    return (
      <div style={S.bigCard}>
        <div style={{ ...S.rank, ...(isRed(c) ? S.red : S.black) }}>{c.r}</div>
        <div style={{ ...S.center, ...(isRed(c) ? S.red : S.black) }}>{c.sym}</div>
        <div style={{ ...S.suit, textAlign: "right", ...(isRed(c) ? S.red : S.black) }}>{c.sym}</div>
      </div>
    );
  };

  const renderTinyCard = (c, i) => (
    <div key={`${c.code}-${i}`} style={S.tinyCard} title={`${c.r} of ${c.s}`}>
      <div style={{ ...S.rank, fontSize: 16, ...(isRed(c) ? S.red : S.black) }}>{c.r}</div>
      <div style={{ display: "grid", placeItems: "center", fontSize: 22, ...(isRed(c) ? S.red : S.black) }}>{c.sym}</div>
      <div style={{ textAlign: "right", ...(isRed(c) ? S.red : S.black) }}>{c.sym}</div>
    </div>
  );

  return (
    <div style={S.wrap}>
      <div style={S.card}>
        <div style={S.row}>
          <h2 style={S.h2}>Card Draw Simulator</h2>
          <span style={S.chip}>
            {withReplacement ? "Mode: with replacement" : "Mode: standard (no replacement)"} · Remaining: {remaining}/{totalCards}
          </span>
        </div>

        {/* Controls */}
        <div style={{ ...S.row, marginTop: 12 }}>
          <div style={S.col}>
            <span style={S.label}>Draw N:</span>
            <input
              type="number"
              min={1}
              step={1}
              value={drawN}
              onChange={(e) => setDrawN(Math.max(1, parseInt(e.target.value || 1)))}
              style={S.inputNum}
            />
            <button style={{ ...S.btn, width: 90 }} onClick={() => draw(1)}>Draw 1</button>
            <button style={{ ...S.btnPrimary, width: 110 }} onClick={() => draw(drawN)}>Draw N</button>
            <button style={{ ...S.btn, width: 100 }} onClick={resetShuffle}>Reset / Shuffle</button>
          </div>

          <div style={S.col}>
            <span style={S.label}>Decks:</span>
            <select value={decks} onChange={(e)=>setDecks(clamp(parseInt(e.target.value||1),1,8))} style={S.select}>
              {Array.from({length:8},(_,i)=>i+1).map(n => <option key={n} value={n}>{n}</option>)}
            </select>

            <label style={{ ...S.label, display:"flex", alignItems:"center", gap:6 }}>
              <input type="checkbox" checked={includeJokers} onChange={(e)=>setIncludeJokers(e.target.checked)} />
              Include Jokers
            </label>

            <label style={{ ...S.label, display:"flex", alignItems:"center", gap:6 }}>
              <input
                type="checkbox"
                checked={withReplacement}
                onChange={(e)=>{ setWithReplacement(e.target.checked); setMode(e.target.checked ? "with-replacement" : "standard"); }}
              />
              With replacement
            </label>

            <span style={S.label}>Seed:</span>
            <input
              value={seedText}
              onChange={(e)=>setSeedText(e.target.value)}
              style={{ ...S.text, width: 160 }}
              placeholder="seed"
            />
            <button
              style={S.btn}
              onClick={() => setSeedText(Math.random().toString(36).slice(2))}
            >
              Randomize
            </button>
          </div>
        </div>

        {/* Stage + Sidebar */}
        <div style={S.grid}>
          {/* Left: last draw + recent */}
          <div style={S.card}>
            <div style={S.flexBetween}>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Last draw</h3>
              <span style={S.label}>{lastDraw.length ? `${lastDraw.length} card(s)` : "—"}</span>
            </div>
            <div style={{ ...S.stage, display: "flex", gap: 16, flexWrap: "wrap", alignItems: "center" }}>
              {lastDraw.length === 0
                ? (<div style={{ ...S.mono, color:"#64748b" }}>Draw to see cards here.</div>)
                : lastDraw.slice(0, 4).map((c, i) => renderBigCard(c))}
              {lastDraw.length > 4 && (
                <div style={{ ...S.mono, color: "#475569" }}>+{lastDraw.length - 4} more…</div>
              )}
            </div>

            <div style={{ ...S.flexBetween, marginTop: 12 }}>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Recent cards</h3>
              <span style={S.label}>Newest first</span>
            </div>
            <div style={S.gridCards}>
              {history.length === 0
                ? <div style={{ ...S.mono, color:"#64748b" }}>—</div>
                : history.slice(0, 24).map((c, i) => renderTinyCard(c, i))}
            </div>
          </div>

          {/* Right: histogram + tools */}
          <div style={S.card}>
            <div style={S.flexBetween}>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Distribution</h3>
              <div style={S.tabs}>
                {histModeOptions.map((t, idx) => (
                  <div key={t} style={S.tab(histMode === t)} onClick={()=>setHistMode(t)}>
                    {t}{idx < histModeOptions.length-1 ? "" : ""}
                  </div>
                ))}
              </div>
            </div>
            <div style={{ height: 260, marginTop: 8 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={histData} margin={{ top: 10, right: 10, left: 0, bottom: 10 }}>
                  <CartesianGrid vertical={false} strokeDasharray="3 3" />
                  <XAxis dataKey="bin" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="count" radius={[8,8,0,0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div style={{ marginTop: 12 }}>
              <div style={{ ...S.label, marginBottom: 6 }}>History (latest 200 shown on copy)</div>
              <div style={{ ...S.mono, background:"#f8fafc", border:"1px solid #e2e8f0", borderRadius: 10, padding: 10, height: 140, overflow:"auto", whiteSpace:"pre-wrap" }}>
                {history.length === 0
                  ? "—"
                  : history.slice(0, 48).map((c, i) => `${i+1}. ${c.r}${c.r==="Joker" ? "" : c.s} (${c.sym})`).join("\n")}
              </div>
              <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                <button style={{ ...S.btn, width: 120 }} onClick={copyHistory}>Copy history</button>
                <button style={{ ...S.btn, width: 140 }} onClick={()=>setHistory([])}>Clear history view</button>
              </div>
            </div>

            <div style={{ marginTop: 12, color: "#475569", fontSize: 13 }}>
              <div>Seed controls the pseudo-random sequence. “With replacement” ignores deck exhaustion.</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
