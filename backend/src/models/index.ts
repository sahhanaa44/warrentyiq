import { Schema, model, Types } from "mongoose";
export const ROLES = ["customer", "officer", "admin", "analyst"] as const;
export type Role = (typeof ROLES)[number];
const t = { timestamps: true };
export const User = model("User", new Schema({ name: { type: String, required: true }, email: { type: String, required: true, unique: true, lowercase: true }, passwordHash: { type: String, required: true }, customerId: String, city: String, region: String, role: { type: String, enum: ROLES, default: "customer", index: true }, demo: Boolean }, t));
export const Product = model("Product", new Schema({ code: { type: String, index: true }, manufacturer: String, price: Number, name: { type: String, required: true }, family: { type: String, index: true }, model: String, warrantyMonths: { type: Number, default: 24 } }, t));
export const Batch = model("Batch", new Schema({ code: { type: String, unique: true }, product: { type: Types.ObjectId, ref: "Product" }, units: Number, manufacturedOn: Date, status: { type: String, default: "normal" } }, t));
export const Registration = model("Registration", new Schema({ customer: { type: Types.ObjectId, ref: "User", index: true }, product: { type: Types.ObjectId, ref: "Product" }, batch: { type: Types.ObjectId, ref: "Batch" }, serial: { type: String, unique: true }, purchasedOn: Date, invoiceUrl: String }, t));
export const Claim = model("Claim", new Schema({
  customer: { type: Types.ObjectId, ref: "User", index: true }, registration: { type: Types.ObjectId, ref: "Registration" }, product: { type: Types.ObjectId, ref: "Product" }, batch: { type: Types.ObjectId, ref: "Batch", index: true },
  code: { type: String, index: true }, serial: String, family: { type: String, index: true }, manufacturer: { type: String, index: true }, model: String, region: String, city: String, cost: { type: Number, default: 0 }, resolutionDays: Number, description: String, symptoms: [String], status: { type: String, enum: ["submitted", "under_review", "info_requested", "approved", "rejected", "resolved"], default: "submitted", index: true },
  priority: { type: String, enum: ["low", "medium", "high"], default: "medium" }, assignedTo: { type: Types.ObjectId, ref: "User" }, attachments: [String],
  history: [{ status: String, by: { type: Types.ObjectId, ref: "User" }, note: String, at: { type: Date, default: Date.now } }], filedOn: { type: Date, default: Date.now, index: true }, resolvedOn: Date }, t));
export const Audit = model("Audit", new Schema({ user: { type: Types.ObjectId, ref: "User" }, role: String, action: String, entity: String, entityId: String, details: Schema.Types.Mixed }, t));
export const Notification = model("Notification", new Schema({ user: { type: Types.ObjectId, ref: "User", index: true }, text: String, read: { type: Boolean, default: false } }, t));
export const Experiment = model("Experiment", new Schema({ user: { type: Types.ObjectId, ref: "User" }, params: Schema.Types.Mixed, nTransactions: Number, nItemsets: Number, nRules: Number, seconds: Number }, t));
export const Policy = model("Policy", new Schema({ name: { type: String, required: true }, months: { type: Number, required: true }, coverage: String, active: { type: Boolean, default: true } }, t));
export const Category = model("Category", new Schema({ name: { type: String, unique: true, required: true }, component: String, severity: { type: String, enum: ["low", "medium", "critical"], default: "medium" } }, t));
export const Review = model("Review", new Schema({ officer: { type: Types.ObjectId, ref: "User" }, claim: String, matchedClaim: String, similarity: Number, decision: { type: String, enum: ["duplicate", "unrelated"] } }, t));
