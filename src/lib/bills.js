// lib/bills.js - one document per bill in `consumables`, with the item rows inside it.
import {
  addDoc, collection, deleteDoc, doc, limit, updateDoc, onSnapshot, orderBy, query, serverTimestamp,
} from "firebase/firestore";
import { db } from "../firebase";

export const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };
const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
export const inr = (n) => Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Indian financial year: April - March, e.g. "2026-27"
const fyName = (start) => `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
export const fyOf = (d = new Date()) => fyName(d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1);
export const fyOptions = () => { const s = parseInt(fyOf().slice(0, 4), 10); return [s - 1, s, s + 1].map(fyName); };

export const blankRow = () => ({ group: "", category: "", item: "", size: "", unit: "", qty: "", rate: "", gst: "" });

export function calcRow(r) {
  const amount = r2(num(r.qty) * num(r.rate));
  const gstAmt = r2((amount * num(r.gst)) / 100);
  return { amount, gstAmt, total: r2(amount + gstAmt) };
}

export function calcBill(rows, transport, roundOff) {
  const parts = rows.map(calcRow);
  const subtotal = r2(parts.reduce((s, p) => s + p.amount, 0));
  const gstTotal = r2(parts.reduce((s, p) => s + p.gstAmt, 0));
  const total = r2(subtotal + gstTotal + num(transport) + num(roundOff));
  return { subtotal, gstTotal, total };
}

// validates the form values and builds the fields stored on a bill (shared by save and edit)
function buildBill({ head, rows, transport, roundOff }) {
  if (!head.billNo.trim()) throw new Error("Enter the Bill No.");
  if (!head.supplier) throw new Error("Select the Supplier.");
  const used = rows.filter((r) => r.group || r.category || r.item || r.qty || r.rate);
  if (!used.length) throw new Error("Add at least one item.");
  used.forEach((r, i) => {
    const n = `Item ${i + 1}`;
    if (!r.group || !r.item) throw new Error(`${n}: choose the Item Group and Item.`);
    if (!r.unit) throw new Error(`${n}: choose the Item Unit.`);
    if (!(num(r.qty) > 0)) throw new Error(`${n}: enter the Qty.`);
    if (r.rate === "" || num(r.rate) < 0) throw new Error(`${n}: enter the Rate.`);
  });
  const items = used.map((r) => ({
    group: r.group, category: r.category, item: r.item, size: r.size, unit: r.unit,
    qty: num(r.qty), rate: num(r.rate), gst: num(r.gst), ...calcRow(r),
  }));
  const t = calcBill(used, transport, roundOff);
  return {
    ...head, billNo: head.billNo.trim(),
    items, subtotal: t.subtotal, gstTotal: t.gstTotal,
    transport: num(transport), roundOff: num(roundOff), total: t.total,
  };
}

export async function saveBill({ head, rows, transport, roundOff, profile }) {
  return addDoc(collection(db, "consumables"), {
    ...buildBill({ head, rows, transport, roundOff }),
    createdBy: profile.uid, createdByName: profile.name, createdAt: serverTimestamp(),
  });
}

// edits a saved bill in place; who entered it (createdBy / createdAt) is kept as it was
export async function updateBill(id, { head, rows, transport, roundOff, profile }) {
  return updateDoc(doc(db, "consumables", id), {
    ...buildBill({ head, rows, transport, roundOff }),
    updatedBy: profile.uid, updatedByName: profile.name, updatedAt: serverTimestamp(),
  });
}

export function listenBills(callback, onError) {
  const q = query(collection(db, "consumables"), orderBy("createdAt", "desc"), limit(200));
  return onSnapshot(q, (snap) => callback(snap.docs.map((d) => ({ id: d.id, ...d.data() }))), onError);
}

export const deleteBill = (id) => deleteDoc(doc(db, "consumables", id));
