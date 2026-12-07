import type { BaseClient } from "../../domaine/base/types";
import { fold, joinFr, wordIndex } from "../../../../packages/socle/domaine/transverse/text";
import { BadRequest, NotFound, moveDays, moveMaybe, perSnapshot, withDb, type Snapshot } from "./shared";

// GET /clients?nom=<name> — 01c « Ce que l’on sait déjà du client »: the company, since when it
// works with Diametral, the campaigns already run for it, the latest scoping meeting and its
// contacts. The name is read accent- and case-blind (« caisse rhodanienne »), as a whole name or
// as whole words of a longer one (« la Caisse Rhodanienne »).

interface CompanyRow {
  id: string;
  name: string;
  sector: string;
  city: string;
  size: string;
  is_client: number;
  account_manager_id: string | null;
  client_since_ms: number | null;
  folded: string;
}

const companiesOf = perSnapshot<CompanyRow[]>(() =>
  withDb((db) =>
    (
      db.prepare(`SELECT id, name, sector, city, size, is_client, account_manager_id, client_since_ms FROM companies`).all() as unknown as Omit<CompanyRow, "folded">[]
    ).map((r) => ({ ...r, folded: fold(r.name) })),
  ),
);

function findCompany(snap: Snapshot, name: string): CompanyRow | undefined {
  const needle = fold(name.trim());
  const companies = companiesOf(snap);
  const exact = companies.find((c) => c.folded === needle);
  if (exact) return exact;
  return companies
    .filter((c) => wordIndex(needle, c.folded) >= 0 || wordIndex(c.folded, needle) >= 0)
    .sort((a, b) => b.is_client - a.is_client || Math.abs(a.folded.length - needle.length) - Math.abs(b.folded.length - needle.length))[0];
}

/** « Mardi … · Hélène Vasseur (DSI adjointe) · Thomas Roux (Responsable data) · Marc Dupuis » → the people of the client. */
function clientPeople(participants: string): string[] {
  return participants
    .split(" · ")
    .map((p) => p.match(/^(.+?)\s*\([^)]*\)$/u)?.[1]?.trim())
    .filter((p): p is string => !!p);
}

export function clientBase(snap: Snapshot, name: string | null): BaseClient {
  if (!name?.trim()) throw new BadRequest("Nom du client attendu (nom=).");
  const company = findCompany(snap, name);
  if (!company) throw new NotFound("Client inconnu");
  const shift = snap.shiftDays;
  const now = Date.now();
  return withDb((db) => {
    const manager = company.account_manager_id
      ? (db.prepare(`SELECT id, first_name || ' ' || last_name AS name FROM team WHERE id = ?`).get(company.account_manager_id) as { id: string; name: string } | undefined)
      : undefined;
    const campaigns = db
      .prepare(
        `SELECT c.id, c.title, c.kind, c.status, c.outcome, c.created_ms, c.launched_ms, c.closed_ms, t.first_name || ' ' || t.last_name AS owner
         FROM campaigns c JOIN team t ON t.id = c.owner_id
         WHERE c.client_id = ? ORDER BY coalesce(c.closed_ms, c.last_activity_ms) DESC`,
      )
      .all(company.id) as unknown as {
      id: string;
      title: string;
      kind: "cdi" | "mission";
      status: string;
      outcome: "pourvue" | "arretee" | null;
      created_ms: number;
      launched_ms: number | null;
      closed_ms: number | null;
      owner: string;
    }[];
    const meeting = db
      .prepare(
        `SELECT m.held_ms, m.participants FROM meetings m JOIN campaigns c ON c.id = m.campaign_id
         WHERE c.client_id = ? AND m.held_ms <= ? ORDER BY m.held_ms DESC LIMIT 1`,
      )
      .get(company.id, moveDays(now, -shift)) as { held_ms: number; participants: string } | undefined;
    const contacts = db
      .prepare(`SELECT first_name || ' ' || last_name AS name, role FROM contacts WHERE company_id = ? ORDER BY id`)
      .all(company.id) as unknown as { name: string; role: string }[];

    const since = moveMaybe(company.client_since_ms, shift);
    const people = meeting ? clientPeople(meeting.participants) : [];
    const live = campaigns.filter((c) => c.status !== "closed");
    return {
      id: company.id,
      name: company.name,
      sector: company.sector,
      city: company.city,
      size: company.size,
      ...(company.is_client && since !== undefined ? { clientSince: new Date(since).getFullYear() } : {}),
      ...(manager ? { accountManager: manager } : {}),
      missions: campaigns
        .filter((c) => c.status === "closed")
        .map((c) => ({
          title: c.title,
          kind: c.kind,
          year: new Date(moveDays(c.launched_ms ?? c.created_ms, shift)).getFullYear(),
          ...(c.outcome ? { outcome: c.outcome } : {}),
        })),
      ...(meeting ? { lastScoping: { at: moveDays(meeting.held_ms, shift), ...(people.length ? { with: joinFr(people) } : {}) } } : {}),
      contacts,
      ...(live.length ? { liveCampaigns: live.map((c) => ({ id: c.id, title: c.title, kind: c.kind, owner: c.owner })) } : {}),
    };
  });
}
