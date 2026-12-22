// Strict rules for what the assistant may propose. Anything not listed here is rejected.
// Value lists MUST match what the app UI uses. Verified against the Lovable repo
// (client-security-compass, src/lib/areas.ts and the risk form) on 2026-12-07.

export const ENUMS = {
  area: ["incident_response", "vulnerability_mgmt", "m365_hardening", "compliance", "client_advisory", "team_process"],
  actionStatus: ["open", "in_progress", "done"],
  riskStatus: ["open", "mitigating", "accepted", "closed"],
  priority: ["low", "medium", "high"],
  recurrence: ["none", "daily", "weekly", "monthly", "quarterly"],
  severity: ["low", "medium", "high", "critical"],
  ticketStatus: ["open", "in_progress", "waiting", "closed"],
  ticketKind: ["event", "incident", "request", "other"],
  accessStatus: ["requested", "pending", "granted", "blocked"],
  noteKind: ["playbook", "lesson", "answer"],
} as const;

type FieldSpec =
  | { kind: "text"; max: number }
  | { kind: "enum"; values: readonly string[] }
  | { kind: "date" }
  | { kind: "int"; min: number; max: number }
  | { kind: "code" };

interface TableSpec {
  fields: Record<string, FieldSpec>;
  required: string[];
  deletable: boolean;
}

const code: FieldSpec = { kind: "code" };
const date: FieldSpec = { kind: "date" };

export const TABLES: Record<string, TableSpec> = {
  clients: {
    fields: {
      code,
      label: { kind: "text", max: 100 },
      qsr_cadence_months: { kind: "int", min: 1, max: 24 },
      next_qsr_date: date,
      notes: { kind: "text", max: 500 },
    },
    required: ["code"],
    deletable: false,
  },
  actions: {
    fields: {
      title: { kind: "text", max: 200 },
      client_code: code,
      area: { kind: "enum", values: ENUMS.area },
      due_date: date,
      status: { kind: "enum", values: ENUMS.actionStatus },
      priority: { kind: "enum", values: ENUMS.priority },
      recurrence: { kind: "enum", values: ENUMS.recurrence },
    },
    required: ["title"],
    deletable: true,
  },
  log_entries: {
    fields: {
      summary: { kind: "text", max: 1000 },
      area: { kind: "enum", values: ENUMS.area },
      entry_date: date,
      client_code: code,
      outcome: { kind: "text", max: 1000 },
    },
    required: ["summary"],
    deletable: true,
  },
  risks: {
    fields: {
      client_code: code,
      title: { kind: "text", max: 200 },
      severity: { kind: "enum", values: ENUMS.severity },
      status: { kind: "enum", values: ENUMS.riskStatus },
      review_date: date,
    },
    required: ["client_code", "title"],
    deletable: false,
  },
  exceptions: {
    fields: {
      client_code: code,
      description: { kind: "text", max: 500 },
      reason: { kind: "text", max: 500 },
      expiry_date: date,
    },
    required: ["client_code", "description"],
    deletable: false,
  },
};

TABLES.tickets = {
  fields: {
    ticket_number: { kind: "text", max: 12 },
    client_code: code,
    title: { kind: "text", max: 200 },
    status: { kind: "enum", values: ENUMS.ticketStatus },
    kind: { kind: "enum", values: ENUMS.ticketKind },
    checked: { kind: "text", max: 1000 },
    closing_note: { kind: "text", max: 1000 },
    closed_on: date,
  },
  required: ["ticket_number", "title"],
  deletable: false,
};

TABLES.access_items = {
  fields: {
    system: { kind: "text", max: 80 },
    status: { kind: "enum", values: ENUMS.accessStatus },
    owner: { kind: "text", max: 60 },
    follow_up_date: date,
    notes: { kind: "text", max: 500 },
  },
  required: ["system"],
  deletable: false,
};

TABLES.notes = {
  fields: {
    title: { kind: "text", max: 120 },
    body: { kind: "text", max: 4000 },
    kind: { kind: "enum", values: ENUMS.noteKind },
  },
  required: ["title", "body"],
  deletable: false,
};

export const OPERATIONS = ["insert", "update", "delete"] as const;

export interface Proposal {
  target_table: string;
  operation: (typeof OPERATIONS)[number];
  payload: Record<string, unknown>;
  summary: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CODE = /^[A-Za-z0-9][A-Za-z0-9-]{1,19}$/;
const TLDS = "com|net|org|io|co\\.uk|uk|local|corp|internal|lan|gov|edu|info|biz|cloud|app|dev|ai|me|us|eu|de|fr|nl|ie|sh";

/** Returns the kinds of identifier found in text. Empty array means it looks clean. */
// Public admin portals and vendor docs that appear in how-to notes. They name a product, not a client,
// so they are allowed. Anything else that looks like a hostname is still rejected.
export const VENDOR_HOSTS = [
  "entra.microsoft.com", "portal.azure.com", "admin.microsoft.com", "security.microsoft.com",
  "intune.microsoft.com", "admin.exchange.microsoft.com", "compliance.microsoft.com",
  "learn.microsoft.com", "support.microsoft.com", "login.microsoftonline.com", "partner.microsoft.com",
  "central.sophos.com", "support.sophos.com", "docs.sophos.com",
];

// Public web links the assistant may be given to read (decision 2026-12-22). A link is allowed only if it is plain
// https to a normal public domain: no login, port, query string or fragment, and no IP address or internal name.
const BLOCKED_HOST_SUFFIXES = [".local", ".internal", ".corp", ".lan", ".home", ".intranet", ".localdomain", ".localhost"];
const URL_RE = /https?:\/\/[^\s<>"'\])]+/gi;
const trimUrl = (s: string) => s.replace(/[.,;:!?]+$/, "");

export function isPublicHttpsUrl(raw: string): boolean {
  try {
    const u = new URL(trimUrl(raw));
    if (u.protocol !== "https:" || u.username || u.password || u.port || u.search || u.hash) return false;
    const host = u.hostname.toLowerCase();
    if (!/^[a-z0-9.-]+$/.test(host) || !host.includes(".") || /^[\d.]+$/.test(host)) return false;
    return !BLOCKED_HOST_SUFFIXES.some((s) => host.endsWith(s));
  } catch {
    return false;
  }
}

export function extractUrls(text: string): string[] {
  return (text.match(URL_RE) ?? []).map(trimUrl);
}

export function findIdentifiers(input: string): string[] {
  // Allowed public links are removed first; any other link or hostname is still reported below.
  let text = input.replace(URL_RE, (m) => (isPublicHttpsUrl(m) ? " " : m));
  for (const h of VENDOR_HOSTS) text = text.replace(new RegExp(`(?<![a-z0-9.-])${h.replace(/\./g, "\\.")}(?![a-z0-9-])`, "gi"), "");
  const found: string[] = [];
  if (/https?:\/\/\S+/i.test(text)) found.push("a web address");
  if (/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(text)) found.push("an email address");
  if (/\b\d{1,3}(?:\.\d{1,3}){3}\b/.test(text)) found.push("an IP address");
  if (/\b(?:[0-9a-f]{1,4}:){3,7}[0-9a-f]{1,4}\b/i.test(text)) found.push("an IPv6 address");
  if (new RegExp(`\\b[a-z0-9-]+(?:\\.[a-z0-9-]+)*\\.(?:${TLDS})\\b`, "i").test(text)) found.push("a hostname");
  return found;
}

function validDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function checkField(name: string, spec: FieldSpec, value: unknown, nullable: boolean): string | null {
  if (value === null) return nullable ? null : `${name} cannot be empty`;
  switch (spec.kind) {
    case "text": {
      if (typeof value !== "string" || !value.trim()) return `${name} must be non-empty text`;
      if (value.length > spec.max) return `${name} is too long (max ${spec.max})`;
      const ids = findIdentifiers(value);
      return ids.length ? `${name} contains ${ids[0]}; use client codes only` : null;
    }
    case "enum":
      return typeof value === "string" && spec.values.includes(value)
        ? null
        : `${name} must be one of: ${spec.values.join(", ")}`;
    case "date":
      return typeof value === "string" && validDate(value) ? null : `${name} must be a real date as YYYY-MM-DD`;
    case "int":
      return Number.isInteger(value) && (value as number) >= spec.min && (value as number) <= spec.max
        ? null
        : `${name} must be a whole number from ${spec.min} to ${spec.max}`;
    case "code":
      return typeof value === "string" && CODE.test(value) ? null : `${name} must be a client code like C-014`;
  }
}

export function validateProposal(raw: unknown): { ok: true; value: Proposal } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") return { ok: false, error: "Proposal must be an object" };
  const r = raw as Record<string, unknown>;
  const table = r.target_table;
  const op = r.operation;
  const payload = r.payload;
  const summary = r.summary;

  if (typeof table !== "string" || !(table in TABLES)) {
    return { ok: false, error: `target_table must be one of: ${Object.keys(TABLES).join(", ")}` };
  }
  if (typeof op !== "string" || !(OPERATIONS as readonly string[]).includes(op)) {
    return { ok: false, error: "operation must be insert, update or delete" };
  }
  if (typeof summary !== "string" || !summary.trim() || summary.length > 300) {
    return { ok: false, error: "summary must be 1 to 300 characters" };
  }
  const sIds = findIdentifiers(summary);
  if (sIds.length) return { ok: false, error: `summary contains ${sIds[0]}; use client codes only` };
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return { ok: false, error: "payload must be an object" };
  }

  const spec = TABLES[table];
  const p = payload as Record<string, unknown>;
  const operation = op as Proposal["operation"];

  if (operation === "delete") {
    if (!spec.deletable) return { ok: false, error: `Deleting from ${table} is not allowed` };
    const keys = Object.keys(p);
    if (keys.length !== 1 || keys[0] !== "id" || typeof p.id !== "string" || !UUID.test(p.id)) {
      return { ok: false, error: "delete payload must be exactly { id: <uuid> }" };
    }
    return { ok: true, value: { target_table: table, operation, payload: { id: p.id }, summary: summary.trim() } };
  }

  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(p)) {
    if (k === "id") {
      if (operation !== "update") return { ok: false, error: "id is only allowed when updating" };
      if (typeof v !== "string" || !UUID.test(v)) return { ok: false, error: "id must be a uuid from the context" };
      clean.id = v;
      continue;
    }
    const fs = spec.fields[k];
    if (!fs) return { ok: false, error: `Field "${k}" is not allowed on ${table}` };
    const nullable = operation === "update" && !spec.required.includes(k);
    const err = checkField(k, fs, v, nullable);
    if (err) return { ok: false, error: err };
    clean[k] = v;
  }

  if (operation === "insert") {
    for (const req of spec.required) {
      if (clean[req] === undefined) return { ok: false, error: `${req} is required to create a ${table} record` };
    }
  } else {
    if (clean.id === undefined) return { ok: false, error: "update needs the record id from the context" };
    if (Object.keys(clean).length < 2) return { ok: false, error: "update needs at least one field to change" };
  }
  return { ok: true, value: { target_table: table, operation, payload: clean, summary: summary.trim() } };
}
