// pages/Bills/Bills.jsx - saved bills, newest first. One row per item, with every field from the Data entry page.
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { listenBills, deleteBill, updateBill, calcRow, calcBill, fyOptions, inr } from "../../lib/bills";
import { listenCatalog, NO_CATEGORY } from "../../lib/masters";
import { canDeleteBills, canEditBills } from "../../lib/permissions";
import "./Bills.css";

const dmy = (s) => (s ? s.split("-").reverse().join("-") : "");
const searchText = (b) =>
  [b.fy, b.unit, b.billNo, b.supplier, b.place, b.createdByName,
    ...(b.items || []).map((i) => [i.group, i.category, i.item, i.size, i.unit].join(" "))].join(" ").toLowerCase();

const NUM_COLS = ["Qty", "Rate", "GST %", "Amount incl. GST", "Transport", "Round Off", "Bill Total (₹)"];
const COLS = ["FY", "Unit", "Received On", "Bill No.", "Bill Date", "Supplier", "Place",
  "Item Group", "Category", "Item", "Size", "Item Unit", "Qty", "Rate", "GST %", "Amount incl. GST",
  "Transport", "Round Off", "Bill Total (₹)", "Entered by"];

const toForm = (b) => ({
  head: { fy: b.fy || "", unit: b.unit || "SIEC", recdOn: b.recdOn || "", billNo: b.billNo || "", billDate: b.billDate || "", supplier: b.supplier || "", place: b.place || "" },
  rows: (b.items || []).map((i) => ({
    group: i.group || "", category: i.category || "", item: i.item || "", size: i.size || "", unit: i.unit || "",
    qty: String(i.qty ?? ""), rate: String(i.rate ?? ""), gst: i.gst ? String(i.gst) : "",
  })),
  transport: b.transport ? String(b.transport) : "",
  roundOff: b.roundOff ? String(b.roundOff) : "",
});

// <select> that always shows the saved value, even if it has since been removed from the list
function Sel({ label, value, options, onChange, required }) {
  const list = value && !options.includes(value) ? [value, ...options] : options;
  return (
    <label className="field"><span className="lbl">{label}{required && <i className="req"> *</i>}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Select</option>
        {list.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    </label>
  );
}

function EditDialog({ bill, cat, profile, onClose }) {
  const init = toForm(bill);
  const [head, setHead] = useState(init.head);
  const [rows, setRows] = useState(init.rows.length ? init.rows : [{ group: "", category: "", item: "", size: "", unit: "", qty: "", rate: "", gst: "" }]);
  const [transport, setTransport] = useState(init.transport);
  const [roundOff, setRoundOff] = useState(init.roundOff);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const groups = cat?.groups || {};
  const ck = (r) => r.category || NO_CATEGORY;
  const setH = (k, v) => setHead((h) => ({ ...h, [k]: v }));
  const setRow = (i, patch) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const totals = calcBill(rows, transport, roundOff);
  const fys = Array.from(new Set([head.fy, ...fyOptions()].filter(Boolean)));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setErr("");
    try { await updateBill(bill.id, { head, rows, transport, roundOff, profile }); onClose(); }
    catch (x) { setErr(x.message); setBusy(false); }
  };

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="modal edit-bill" onSubmit={submit}>
        <h2>Edit bill {bill.billNo}</h2>
        <div className="grid-head">
          <Sel label="FY" value={head.fy} options={fys} onChange={(v) => setH("fy", v)} />
          <div className="field"><span className="lbl">Unit</span>
            <div className="seg">
              {["SIEC", "ST"].map((u) => <button key={u} type="button" className={`seg-btn ${head.unit === u ? "active" : ""}`} onClick={() => setH("unit", u)}>{u}</button>)}
            </div>
          </div>
          <label className="field"><span className="lbl">Received on</span><input type="date" value={head.recdOn} onChange={(e) => setH("recdOn", e.target.value)} /></label>
          <label className="field"><span className="lbl">Bill No.<i className="req"> *</i></span><input value={head.billNo} onChange={(e) => setH("billNo", e.target.value)} /></label>
          <label className="field"><span className="lbl">Bill Date</span><input type="date" value={head.billDate} onChange={(e) => setH("billDate", e.target.value)} /></label>
          <Sel label="Supplier" required value={head.supplier} options={cat?.suppliers || []} onChange={(v) => setH("supplier", v)} />
          <Sel label="Place" value={head.place} options={cat?.places || []} onChange={(v) => setH("place", v)} />
        </div>

        <h3 className="edit-sub">Items</h3>
        {rows.map((r, i) => {
          const c = calcRow(r);
          return (
            <div className="line" key={i}>
              <div className="line-head">
                <span>Item {i + 1}</span>
                {rows.length > 1 && <button type="button" className="link-btn" onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}>Remove</button>}
              </div>
              <div className="grid-line">
                <Sel label="Item Group" value={r.group} options={Object.keys(groups)} onChange={(v) => setRow(i, { group: v, category: "", item: "", size: "" })} />
                <Sel label="Category" value={r.category} options={Object.keys(groups[r.group] || {}).filter((k) => k !== NO_CATEGORY)} onChange={(v) => setRow(i, { category: v, item: "", size: "" })} />
                <Sel label="Item" value={r.item} options={Object.keys(groups[r.group]?.[ck(r)] || {})} onChange={(v) => setRow(i, { item: v, size: "" })} />
                <Sel label="Size" value={r.size} options={groups[r.group]?.[ck(r)]?.[r.item] || []} onChange={(v) => setRow(i, { size: v })} />
              </div>
              <div className="grid-line second">
                <Sel label="Item Unit" value={r.unit} options={cat?.units || []} onChange={(v) => setRow(i, { unit: v })} />
                <label className="field"><span className="lbl">Qty</span><input type="number" min="0" step="any" value={r.qty} onChange={(e) => setRow(i, { qty: e.target.value })} /></label>
                <label className="field"><span className="lbl">Rate</span><input type="number" min="0" step="any" value={r.rate} onChange={(e) => setRow(i, { rate: e.target.value })} /></label>
                <label className="field"><span className="lbl">GST %</span><input type="number" min="0" step="any" value={r.gst} onChange={(e) => setRow(i, { gst: e.target.value })} /></label>
                <div className="field"><span className="lbl">Amount incl. GST</span><div className="readout">{inr(c.total)}</div></div>
              </div>
            </div>
          );
        })}
        <button type="button" className="btn secondary" onClick={() => setRows((rs) => [...rs, { group: "", category: "", item: "", size: "", unit: "", qty: "", rate: "", gst: "" }])}>+ Add item</button>

        <div className="edit-totals">
          <label className="field"><span className="lbl">Transport</span><input type="number" step="any" value={transport} onChange={(e) => setTransport(e.target.value)} /></label>
          <label className="field"><span className="lbl">Round off</span><input type="number" step="any" value={roundOff} onChange={(e) => setRoundOff(e.target.value)} placeholder="+ / −" /></label>
          <div className="field"><span className="lbl">Items + GST</span><div className="readout">{inr(totals.subtotal + totals.gstTotal)}</div></div>
          <div className="field"><span className="lbl">Total</span><div className="readout"><b>₹ {inr(totals.total)}</b></div></div>
        </div>

        {err && <div className="msg error" style={{ marginTop: 12 }}>{err}</div>}
        <div className="dialog-actions">
          <button type="button" className="btn secondary" onClick={onClose}>Cancel</button>
          <button className="btn" disabled={busy}>{busy ? "Saving…" : "Save changes"}</button>
        </div>
      </form>
    </div>
  );
}

export default function Bills() {
  const { profile } = useAuth();
  const [bills, setBills] = useState(null);
  const [cat, setCat] = useState(null);
  const [editing, setEditing] = useState(null);
  const [q, setQ] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => listenBills(setBills, (e) => setErr(e.message)), []);
  useEffect(() => listenCatalog(setCat, (e) => setErr(e.message)), []);
  // frozen columns keep their natural width: measure them so each one sticks right after the previous one
  const wrap = useRef(null);
  const table = useRef(null);
  const [scrolled, setScrolled] = useState(false);
  const measure = () => {
    const ths = table.current?.querySelectorAll("thead th.fz");
    if (!ths) return;
    let left = 0;
    ths.forEach((th, k) => { table.current.style.setProperty(`--l${k}`, `${left}px`); left += th.getBoundingClientRect().width; });
  };
  const text = q.trim().toLowerCase();
  const list = (bills || []).filter((b) => !text || searchText(b).includes(text));
  useLayoutEffect(() => {
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [bills, q]);
  const showActions = canEditBills(profile) || canDeleteBills(profile);
  const colCount = COLS.length + (showActions ? 1 : 0);

  const remove = async (b) => {
    if (!window.confirm(`Delete bill ${b.billNo} from ${b.supplier}? This cannot be undone.`)) return;
    try { await deleteBill(b.id); } catch (e) { setErr(e.message); }
  };

  return (
    <div className="page bills-page">
      <span className="eyebrow">Purchases</span>
      <h1>Entries</h1>
      {err && <div className="msg error" style={{ marginBottom: 14 }}>{err}</div>}
      <div className="toolbar">
        <input className="input" style={{ maxWidth: 320 }} placeholder="Search bill, supplier, item…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div ref={wrap} className={`table-wrap bills-wrap ${scrolled ? "scrolled" : ""}`} onScroll={(e) => setScrolled(e.currentTarget.scrollLeft > 0)}>
        <table ref={table} className="data bills-table">
          <thead>
            <tr>
              {COLS.map((c, k) => <th key={c} className={[k < 6 ? `fz f${k}` : "", k === 5 ? "fz-last" : "", NUM_COLS.includes(c) ? "num" : ""].join(" ")}>{c}</th>)}
              {showActions && <th />}
            </tr>
          </thead>
          <tbody>
            {list.map((b, n) => {
              const items = b.items?.length ? b.items : [{}];
              const span = items.length;
              return (
                <Fragment key={b.id}>
                  {items.map((it, i) => (
                    <tr key={i} className={`${i === 0 ? "bill-first" : "bill-cont"} ${n % 2 ? "alt" : ""}`}>
                      <td className="fz f0">{b.fy}</td>
                      <td className="fz f1">{b.unit}</td>
                      <td className="fz f2">{dmy(b.recdOn)}</td>
                      <td className="fz f3 billno">{b.billNo}</td>
                      <td className="fz f4">{dmy(b.billDate)}</td>
                      <td className="fz f5 fz-last">{b.supplier}</td>
                      <td>{b.place}</td>
                      <td>{it.group}</td><td>{it.category}</td><td>{it.item}</td><td>{it.size}</td><td>{it.unit}</td>
                      <td className="num">{it.qty}</td>
                      <td className="num">{it.rate != null ? inr(it.rate) : ""}</td>
                      <td className="num">{it.gst ?? ""}</td>
                      <td className="num">{it.item ? inr(it.total ?? calcRow(it).total) : ""}</td>
                      {i === 0 && (
                        <>
                          <td rowSpan={span} className="num">{inr(b.transport)}</td>
                          <td rowSpan={span} className="num">{inr(b.roundOff)}</td>
                          <td rowSpan={span} className="num strong">{inr(b.total)}</td>
                          <td rowSpan={span}>{b.createdByName}</td>
                          {showActions && (
                            <td rowSpan={span}>
                              <div className="row-actions">
                                {canEditBills(profile) && <button className="btn secondary small" onClick={() => setEditing(b)}>Edit</button>}
                                {canDeleteBills(profile) && <button className="btn danger small" onClick={() => remove(b)}>Delete</button>}
                              </div>
                            </td>
                          )}
                        </>
                      )}
                    </tr>
                  ))}
                </Fragment>
              );
            })}
            {bills && list.length === 0 && <tr><td colSpan={colCount} className="empty">No bills found.</td></tr>}
            {!bills && <tr><td colSpan={colCount} className="empty">Loading…</td></tr>}
          </tbody>
        </table>
      </div>
      {editing && <EditDialog bill={editing} cat={cat} profile={profile} onClose={() => setEditing(null)} />}
    </div>
  );
}
