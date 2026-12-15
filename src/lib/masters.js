// lib/masters.js - dropdown lists, stored once in masters/catalog so every user sees the same options.
//
//   masters/catalog {
//     groups: { "Welding Accessories": { "Electrodes": { "6013": ["3.15 x 350", ...], "7018": [...] } },
//               "Cutting Accessories": { "Gases": { "O2": [], "CO2": [], ... } } },
//     units: [...], suppliers: [...], places: [...]
//   }
import { doc, onSnapshot, setDoc, updateDoc, arrayUnion, arrayRemove, deleteField, FieldPath } from "firebase/firestore";
import { db } from "../firebase";

// Hidden storage key for Items that have no Category (never shown in the Category list).
export const NO_CATEGORY = "(None)";

const ref = doc(db, "masters", "catalog");
const sizes = ["3.15 x 350", "3.15 x 450", "4.00 x 450"];

export const DEFAULT_CATALOG = {
  groups: {
    "Welding Accessories": { Electrodes: { "6013": [...sizes], "7018": [...sizes] } },
    "Cutting Accessories": { Gases: { O2: [], CO2: [], DA: [], Organ: [] } },
  },
  units: ["Nos.", "Kg.", "Mt.", "Cm. M", "Ltrs."],
  suppliers: [],
  places: [],
};

// Live catalog. The first time ever, the lists from the Excel sheet are written in.
export function listenCatalog(callback, onError) {
  return onSnapshot(
    ref,
    (snap) => {
      if (snap.exists()) return callback(snap.data());
      setDoc(ref, DEFAULT_CATALOG).catch((e) => onError?.(e));
    },
    onError
  );
}

const norm = (s) => String(s).toLowerCase().replace(/\s+/g, "");

// kind: group | category | item | size | unit | supplier | place
// ctx: the parent choices ({ group, category, item }); cat: the current catalog (for the duplicate check)
export async function addOption(kind, raw, ctx = {}, cat = {}) {
  const name = String(raw || "").trim().replace(/\s+/g, " ");
  if (!name) throw new Error("Type a name first.");
  if (name.length > 60) throw new Error("That name is too long.");
  const g = cat.groups || {};
  let existing = [];
  let write;
  switch (kind) {
    case "group":
      existing = Object.keys(g);
      write = () => updateDoc(ref, new FieldPath("groups", name), {});
      break;
    case "category":
      existing = Object.keys(g[ctx.group] || {});
      write = () => updateDoc(ref, new FieldPath("groups", ctx.group, name), {});
      break;
    case "item":
      existing = Object.keys(g[ctx.group]?.[ctx.category] || {});
      write = () => updateDoc(ref, new FieldPath("groups", ctx.group, ctx.category, name), []);
      break;
    case "size":
      existing = g[ctx.group]?.[ctx.category]?.[ctx.item] || [];
      write = () => updateDoc(ref, new FieldPath("groups", ctx.group, ctx.category, ctx.item), arrayUnion(name));
      break;
    case "unit": case "supplier": case "place": {
      const field = { unit: "units", supplier: "suppliers", place: "places" }[kind];
      existing = cat[field] || [];
      write = () => updateDoc(ref, field, arrayUnion(name));
      break;
    }
    default: throw new Error("Unknown list.");
  }
  const dup = existing.find((x) => norm(x) === norm(name));
  if (dup) throw new Error(`"${dup}" already exists.`);
  await write();
  return name;
}

// Removes one option from a list. Deleting a group / category / item also removes everything under it.
// Bills that were already saved keep their text, so they are not affected.
export async function removeOption(kind, name, ctx = {}) {
  switch (kind) {
    case "group":
      return updateDoc(ref, new FieldPath("groups", name), deleteField());
    case "category":
      return updateDoc(ref, new FieldPath("groups", ctx.group, name), deleteField());
    case "item":
      return updateDoc(ref, new FieldPath("groups", ctx.group, ctx.category, name), deleteField());
    case "size":
      return updateDoc(ref, new FieldPath("groups", ctx.group, ctx.category, ctx.item), arrayRemove(name));
    case "unit": case "supplier": case "place": {
      const field = { unit: "units", supplier: "suppliers", place: "places" }[kind];
      return updateDoc(ref, field, arrayRemove(name));
    }
    default: throw new Error("Unknown list.");
  }
}
