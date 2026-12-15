// pages/Bills/Bills.jsx - saved bills, newest first
import { useEffect, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { listenBills, deleteBill, inr } from "../../lib/bills";
import { canDeleteBills } from "../../lib/permissions";

const dmy = (s) => (s ? s.split("-").reverse().join("-") : "");
const summary = (b) =>
  (b.items || []).map((i) => `${i.item}${i.size ? " " + i.size : ""} · ${i.qty} ${i.unit}`).join(", ");

export default function Bills() {
  const { profile } = useAuth();
  const [bills, setBills] = useState(null);
  const [q, setQ] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => listenBills(setBills, (e) => setErr(e.message)), []);
  const text = q.trim().toLowerCase();
  const list = (bills || []).filter((b) => !text || [b.billNo, b.poNo, b.supplier, b.place, summary(b)].join(" ").toLowerCase().includes(text));

  const remove = async (b) => {
    if (!window.confirm(`Delete bill ${b.billNo} from ${b.supplier}? This cannot be undone.`)) return;
    try { await deleteBill(b.id); } catch (e) { setErr(e.message); }
  };

  return (
    <div className="page">
      <span className="eyebrow">Purchases</span>
      <h1>Entries</h1>
      {err && <div className="msg error" style={{ marginBottom: 14 }}>{err}</div>}
      <div className="toolbar">
        <input className="input" style={{ maxWidth: 320 }} placeholder="Search bill, PO, supplier, item…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="table-wrap">
        <table className="data">
          <thead><tr><th>Bill Date</th><th>Bill No.</th><th>PO No.</th><th>Unit</th><th>Supplier</th><th>Items</th><th style={{ textAlign: "right" }}>Total (₹)</th><th>Entered by</th>{canDeleteBills(profile) && <th />}</tr></thead>
          <tbody>
            {list.map((b) => (
              <tr key={b.id}>
                <td>{dmy(b.billDate)}</td><td>{b.billNo}</td><td>{b.poNo}</td><td>{b.unit}</td><td>{b.supplier}</td>
                <td style={{ maxWidth: 320, whiteSpace: "normal", lineHeight: 1.4 }}>{summary(b)}</td>
                <td style={{ textAlign: "right", fontFamily: "var(--mono)", fontSize: 13.5 }}>{inr(b.total)}</td>
                <td>{b.createdByName}</td>
                {canDeleteBills(profile) && <td><button className="btn danger small" onClick={() => remove(b)}>Delete</button></td>}
              </tr>
            ))}
            {bills && list.length === 0 && <tr><td colSpan={9} className="empty">No bills found.</td></tr>}
            {!bills && <tr><td colSpan={9} className="empty">Loading…</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
