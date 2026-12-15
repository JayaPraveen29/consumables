// pages/DataEntry/DataEntry.jsx - one bill (header + any number of item rows). Every dropdown has a + to add an option and a bin icon next to each option to delete it.
import { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { listenCatalog, addOption, removeOption, NO_CATEGORY } from "../../lib/masters";
import { blankRow, calcRow, calcBill, fyOf, fyOptions, inr, saveBill } from "../../lib/bills";
import "./DataEntry.css";

const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const blankHead = () => ({ fy: fyOf(), unit: "SIEC", recdOn: "", billNo: "", billDate: today(), supplier: "", place: "" });

const TrashIcon = () => <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v6M14 11v6" /></svg>;

function Pick({ label, value, options, onChange, onAdd, onDelete, addDisabled, addHint, required }) {
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState({ up: false, max: 248 });
  const box = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  const choose = (v) => { onChange(v); setOpen(false); };
  return (
    <div className="field">
      <span className="lbl">{label}{required && <i className="req"> *</i>}</span>
      <div className="pick">
        <div className="dd" ref={box}>
          <button type="button" className={`dd-trigger ${value ? "" : "placeholder"}`} aria-haspopup="listbox" aria-expanded={open} onClick={() => {
            if (!open && box.current) {
              // open upward when there is not enough room below the box
              const r = box.current.getBoundingClientRect();
              const below = window.innerHeight - r.bottom - 12;
              const above = r.top - 12;
              const up = below < 248 && above > below;
              setPlace({ up, max: Math.max(120, Math.min(248, up ? above : below)) });
            }
            setOpen((o) => !o);
          }}>
            <span>{value || "Select"}</span>
            <svg className="ico dd-caret" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
          </button>
          {open && (
            <ul className={`dd-menu ${place.up ? "up" : ""}`} style={{ maxHeight: place.max }} role="listbox" aria-label={label}>
              <li><button type="button" className="dd-opt muted" onClick={() => choose("")}>Select</button></li>
              {options.length === 0 && <li className="dd-empty">No options yet</li>}
              {options.map((o) => (
                <li key={o} className={`dd-row ${o === value ? "selected" : ""}`}>
                  <button type="button" role="option" aria-selected={o === value} className="dd-opt" onClick={() => choose(o)}>{o}</button>
                  <button type="button" className="dd-del" title={`Delete ${o}`} aria-label={`Delete ${o}`} onClick={() => { setOpen(false); onDelete(o); }}><TrashIcon /></button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <button type="button" className="plus" onClick={onAdd} disabled={addDisabled}
          title={addDisabled ? addHint : `Add new ${label.toLowerCase()}`} aria-label={`Add new ${label}`}>+</button>
      </div>
    </div>
  );
}

function DeleteDialog({ del, onConfirm, onClose }) {
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true); setErr("");
    try { await onConfirm(); } catch (x) { setErr(x.message); setBusy(false); }
  };
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal add-dialog" role="alertdialog" aria-label={`Delete ${del.label}`}>
        <h2>Delete {del.label}?</h2>
        <p className="sub" style={{ marginBottom: 0 }}>
          <b>{del.name}</b> will be removed from the list for everyone.
          {del.cascade && ` This also removes everything under it.`} Bills that are already saved are not changed.
        </p>
        {err && <div className="msg error" style={{ marginTop: 12 }}>{err}</div>}
        <div className="dialog-actions">
          <button type="button" className="btn secondary" onClick={onClose}>Cancel</button>
          <button type="button" className="btn danger" disabled={busy} onClick={go}>{busy ? "Deleting…" : "Delete"}</button>
        </div>
      </div>
    </div>
  );
}

function AddDialog({ dlg, onSave, onClose }) {
  const [name, setName] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setErr("");
    try { await onSave(name); } catch (x) { setErr(x.message); setBusy(false); }
  };
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="modal add-dialog" onSubmit={submit}>
        <h2>{dlg.title}</h2>
        {dlg.hint && <p className="sub">{dlg.hint}</p>}
        <input className="input" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder={dlg.placeholder || ""} />
        {err && <div className="msg error" style={{ marginTop: 12 }}>{err}</div>}
        <div className="dialog-actions">
          <button type="button" className="btn secondary" onClick={onClose}>Cancel</button>
          <button className="btn" disabled={busy}>{busy ? "Saving…" : "Add"}</button>
        </div>
      </form>
    </div>
  );
}

export default function DataEntry() {
  const { profile } = useAuth();
  const [cat, setCat] = useState(null);
  const [head, setHead] = useState(blankHead);
  const [rows, setRows] = useState([blankRow()]);
  const [transport, setTransport] = useState("");
  const [roundOff, setRoundOff] = useState("");
  const [dlg, setDlg] = useState(null);
  const [del, setDel] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState({ type: "", text: "" });

  useEffect(() => listenCatalog(setCat, (e) => setNotice({ type: "error", text: e.message })), []);
  const totals = useMemo(() => calcBill(rows, transport, roundOff), [rows, transport, roundOff]);

  if (!cat) return <div className="page"><p className="sub">{notice.text || "Loading…"}</p></div>;

  const setH = (k, v) => setHead((h) => ({ ...h, [k]: v }));
  const setRow = (i, patch) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const groups = cat.groups || {};
  // a blank Category is stored under a hidden key, so Items can be used without choosing one
  const ck = (r) => r.category || NO_CATEGORY;
  const opts = {
    category: (r) => Object.keys(groups[r.group] || {}).filter((k) => k !== NO_CATEGORY),
    item: (r) => Object.keys(groups[r.group]?.[ck(r)] || {}),
    size: (r) => groups[r.group]?.[ck(r)]?.[r.item] || [],
  };

  // opens the + dialog; once the option is saved it is selected straight away
  const openAdd = (kind, title, ctx, apply, extra = {}) => setDlg({ kind, title, ctx, apply, ...extra });
  const submitAdd = async (name) => {
    const clean = await addOption(dlg.kind, name, dlg.ctx, cat);
    dlg.apply(clean);
    setDlg(null);
  };

  // opens the delete confirmation; once removed, any selection that used the option is cleared
  const clearRows = (match, patch) => setRows((rs) => rs.map((r) => (match(r) ? { ...r, ...patch } : r)));
  const openDelete = (kind, label, name, ctx, afterDelete, cascade = false) => setDel({ kind, label, name, ctx, afterDelete, cascade });
  const confirmDelete = async () => {
    await removeOption(del.kind, del.name, del.ctx);
    del.afterDelete();
    setDel(null);
  };
  const noChild = { category: "", item: "", size: "" };

  const save = async () => {
    setBusy(true); setNotice({ type: "", text: "" });
    try {
      await saveBill({ head, rows, transport, roundOff, profile });
      setNotice({ type: "ok", text: `Bill ${head.billNo.trim()} saved.` });
      setHead((h) => ({ ...blankHead(), fy: h.fy, unit: h.unit }));
      setRows([blankRow()]); setTransport(""); setRoundOff("");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) { setNotice({ type: "error", text: e.message }); }
    finally { setBusy(false); }
  };

  return (
    <div className="page entry">
      <span className="eyebrow">Purchases</span>
      <h1>Data entry</h1>
      {notice.text && <div className={`msg ${notice.type}`} style={{ marginBottom: 16 }}>{notice.text}</div>}

      <div className="entry-layout">
      <div className="entry-main">
      <section className="panel">
        <h2>Bill details</h2>
        <div className="grid-head">
          <label className="field"><span className="lbl">FY</span>
            <select value={head.fy} onChange={(e) => setH("fy", e.target.value)}>{fyOptions().map((f) => <option key={f}>{f}</option>)}</select>
          </label>
          <div className="field"><span className="lbl">Unit</span>
            <div className="seg">
              {["SIEC", "ST"].map((u) => (
                <button key={u} type="button" className={`seg-btn ${head.unit === u ? "active" : ""}`} onClick={() => setH("unit", u)}>{u}</button>
              ))}
            </div>
          </div>
          <label className="field"><span className="lbl">Received on</span><input type="date" value={head.recdOn} onChange={(e) => setH("recdOn", e.target.value)} /></label>
          <label className="field"><span className="lbl">Bill No.<i className="req"> *</i></span><input value={head.billNo} onChange={(e) => setH("billNo", e.target.value)} /></label>
          <label className="field"><span className="lbl">Bill Date</span><input type="date" value={head.billDate} onChange={(e) => setH("billDate", e.target.value)} /></label>
          <Pick label="Supplier" required value={head.supplier} options={cat.suppliers || []} onChange={(v) => setH("supplier", v)}
            onAdd={() => openAdd("supplier", "Add supplier", {}, (n) => setH("supplier", n), { placeholder: "Supplier name" })}
            onDelete={(n) => openDelete("supplier", "supplier", n, {}, () => head.supplier === n && setH("supplier", ""))} />
          <Pick label="Place" value={head.place} options={cat.places || []} onChange={(v) => setH("place", v)}
            onAdd={() => openAdd("place", "Add place", {}, (n) => setH("place", n), { placeholder: "Place" })}
            onDelete={(n) => openDelete("place", "place", n, {}, () => head.place === n && setH("place", ""))} />
        </div>
      </section>

      <section className="panel">
        <h2>Items</h2>
        {rows.map((r, i) => {
          const c = calcRow(r);
          return (
            <div className="line" key={i}>
              <div className="line-head">
                <span>Item {i + 1}</span>
                {rows.length > 1 && <button type="button" className="link-btn" onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}>Remove</button>}
              </div>
              <div className="grid-line">
                <Pick label="Item Group" value={r.group} options={Object.keys(groups)}
                  onChange={(v) => setRow(i, { group: v, category: "", item: "", size: "" })}
                  onAdd={() => openAdd("group", "Add item group", {}, (n) => setRow(i, { group: n, category: "", item: "", size: "" }))}
                  onDelete={(n) => openDelete("group", "item group", n, {}, () => clearRows((x) => x.group === n, { group: "", ...noChild }), true)} />
                <Pick label="Category" value={r.category} options={opts.category(r)} addDisabled={!r.group} addHint="Choose an Item Group first"
                  onChange={(v) => setRow(i, { category: v, item: "", size: "" })}
                  onAdd={() => openAdd("category", "Add category", { group: r.group }, (n) => setRow(i, { category: n, item: "", size: "" }), { hint: `Under ${r.group}` })}
                  onDelete={(n) => openDelete("category", "category", n, { group: r.group }, () => clearRows((x) => x.group === r.group && x.category === n, noChild), true)} />
                <Pick label="Item" value={r.item} options={opts.item(r)} addDisabled={!r.group} addHint="Choose an Item Group first"
                  onChange={(v) => setRow(i, { item: v, size: "" })}
                  onAdd={() => openAdd("item", "Add item", { group: r.group, category: ck(r) }, (n) => setRow(i, { item: n, size: "" }), { hint: `Under ${r.group}${r.category ? " › " + r.category : ""}`,  })}
                  onDelete={(n) => openDelete("item", "item", n, { group: r.group, category: ck(r) }, () => clearRows((x) => x.group === r.group && x.category === r.category && x.item === n, { item: "", size: "" }), true)} />
                <Pick label="Size" value={r.size} options={opts.size(r)} addDisabled={!r.item} addHint="Choose an Item first"
                  onChange={(v) => setRow(i, { size: v })}
                  onAdd={() => openAdd("size", "Add size", { group: r.group, category: ck(r), item: r.item }, (n) => setRow(i, { size: n }), { hint: `Only for ${r.item}`,  })}
                  onDelete={(n) => openDelete("size", "size", n, { group: r.group, category: ck(r), item: r.item }, () => clearRows((x) => x.group === r.group && x.category === r.category && x.item === r.item && x.size === n, { size: "" }))} />
              </div>
              <div className="grid-line second">
                <Pick label="Item Unit" value={r.unit} options={cat.units || []} onChange={(v) => setRow(i, { unit: v })}
                  onAdd={() => openAdd("unit", "Add item unit", {}, (n) => setRow(i, { unit: n }), { hint: "Available for every item",  })}
                  onDelete={(n) => openDelete("unit", "item unit", n, {}, () => clearRows((x) => x.unit === n, { unit: "" }))} />
                <label className="field"><span className="lbl">Qty</span><input type="number" min="0" step="any" value={r.qty} onChange={(e) => setRow(i, { qty: e.target.value })} /></label>
                <label className="field"><span className="lbl">Rate</span><input type="number" min="0" step="any" value={r.rate} onChange={(e) => setRow(i, { rate: e.target.value })} /></label>
                <label className="field"><span className="lbl">GST %</span><input type="number" min="0" step="any" value={r.gst} onChange={(e) => setRow(i, { gst: e.target.value })} /></label>
                <div className="field"><span className="lbl">Amount incl. GST</span><div className="readout">{inr(c.total)}</div></div>
              </div>
            </div>
          );
        })}
        <button type="button" className="btn secondary" style={{ marginTop: 14 }} onClick={() => setRows((rs) => [...rs, blankRow()])}>+ Add item</button>
      </section>

      </div>

      <aside className="bill-summary">
        <h2>Bill summary</h2>
        <div className="sum-row"><span>Items total</span><b>{inr(totals.subtotal)}</b></div>
        <div className="sum-row"><span>GST</span><b>{inr(totals.gstTotal)}</b></div>
        <div className="sum-row"><span>Transport</span><input type="number" step="any" value={transport} onChange={(e) => setTransport(e.target.value)} /></div>
        <div className="sum-row"><span>Round off</span><input type="number" step="any" value={roundOff} onChange={(e) => setRoundOff(e.target.value)} placeholder="+ / −" /></div>
        <div className="sum-row grand"><span>Total</span><b>₹ {inr(totals.total)}</b></div>
        <button className="btn save" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save bill"}</button>
            </aside>
      </div>

      {del && <DeleteDialog del={del} onConfirm={confirmDelete} onClose={() => setDel(null)} />}
      {dlg && <AddDialog dlg={dlg} onSave={submitAdd} onClose={() => setDlg(null)} />}
    </div>
  );
}
