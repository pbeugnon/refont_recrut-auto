import { createContext, useContext, useEffect, useReducer, useRef, type ReactNode } from "react";
import { composeDraft } from "../../../../modules/hunting/domaine/drafts";
import { useSettings } from "./settings";
import type { ScopingEvent } from "../../../../modules/scoping/domaine/scoping/protocol";
import { filledCount, selectedCandidates } from "../../domaine/data/campaign";
import type { FieldKey, FieldValues } from "../../domaine/data/fields";
import { emptyNeed, fieldsFromNeed, type Need } from "../../../../modules/scoping/domaine/data/need";
import { isDeletedCampaign } from "./deletedCampaigns";
import { seedCampaigns } from "../../domaine/data/seed";
import type { Campaign, Candidate, Draft, Intent, Message, PortraitChange, PortraitVersion, RefineAdvice, RefineEffect, Reading, Score, Segment } from "../../domaine/data/types";
import { CURRENT_USER } from "../../domaine/data/user";

// In-memory store for the POC, persisted in localStorage. In the target product this is
// server state (React Query); the reducer shape stays the same for the streaming part.
// Every recruiter action applies at once (optimistic UI); simulated servers confirm later.

type Action =
  | { type: "create"; id: string; fields?: FieldValues; title?: string; intro?: string; need?: Need }
  /** Speedway 01: the recruiter checks or unchecks a target profile. */
  | { type: "needToggleTarget"; campaignId: string; targetId: string }
  /** Speedway 01: the recruiter moves a handle of « Expérience attendue ». */
  | { type: "needSetExperience"; campaignId: string; min: number; max: number }
  /** Speedway: any other change of the need made from a screen (01b, 01e, 03b…). */
  | { type: "needPatch"; campaignId: string; patch: Partial<Need> }
  /** Speedway: any other change of a campaign (meeting state of 01c–01e, owner…). */
  | { type: "campaignPatch"; campaignId: string; patch: Partial<Campaign> }
  /** Speedway 00b: a campaign of the team opened from the base, added once (by id). */
  | { type: "importCampaign"; campaign: Campaign }
  | { type: "closeCampaign"; campaignId: string }
  | { type: "reopenCampaign"; campaignId: string }
  /** 00b « Supprimer… »: the campaign leaves the store (« Annuler » puts it back with `importCampaign`). */
  | { type: "deleteCampaign"; campaignId: string }
  | { type: "addCandidate"; campaignId: string; candidate: Candidate }
  | { type: "userMessage"; campaignId: string; userId: string; replyId: string; text: string }
  | { type: "retry"; campaignId: string; replyId: string }
  | { type: "scopingEvent"; campaignId: string; replyId: string; event: ScopingEvent }
  | { type: "askFields"; campaignId: string; replyId: string; keys: FieldKey[] }
  | { type: "launch"; campaignId: string; total: number }
  | { type: "searchProgress"; campaignId: string; read: number; candidate?: Candidate }
  | { type: "searchDone"; campaignId: string }
  | { type: "removeCandidate"; campaignId: string; candidateId: string }
  | { type: "restoreCandidate"; campaignId: string; candidateId: string }
  | { type: "draftSet"; campaignId: string; candidateId: string; draft: Draft }
  | { type: "draftEdit"; campaignId: string; candidateId: string; paragraphs: Segment[][] }
  | { type: "draftReviewed"; campaignId: string; candidateId: string }
  | { type: "send"; campaignId: string; candidateId: string; text: string }
  | { type: "sendFailed"; campaignId: string; candidateId: string }
  | { type: "replyArrived"; campaignId: string; candidateId: string; text: string }
  | { type: "readingDone"; campaignId: string; candidateId: string; reading: Reading; score: Score }
  | { type: "replyRead"; campaignId: string; candidateId: string }
  | { type: "changeIntent"; campaignId: string; candidateId: string; intent: Intent; summary: string }
  | { type: "setScore"; campaignId: string; candidateId: string; score: Score | undefined }
  | { type: "refineAsk"; campaignId: string; userId: string; replyId: string; text: string; mode?: "advice" }
  /** 03b: the answer about the filters (lib/refineAdvice.ts). */
  | { type: "refineAdvised"; campaignId: string; replyId: string; advice: RefineAdvice }
  /** 03b « Préparer cette modification »: the change suggested in an answer, proposed with its effect. */
  | { type: "refinePropose"; campaignId: string; adviceId: string; replyId: string; change: PortraitChange; effect: RefineEffect }
  | { type: "refineResult"; campaignId: string; replyId: string; change?: PortraitChange; effect?: RefineEffect }
  | { type: "refineApply"; campaignId: string; replyId: string }
  | { type: "refineCancel"; campaignId: string; replyId: string }
  | { type: "refineUndo"; campaignId: string }
  | { type: "recomposeDrafts" }
  | { type: "reset" };

const STORAGE_KEY = "recrutauto-poc:campaigns:v3";
/** Seed campaigns that came with Speedway: added to campaigns stored before them. */
const LATE_SEEDS = new Set(["mission-migration-cloud"]);

function updateCampaign(state: Campaign[], id: string, fn: (c: Campaign) => Campaign): Campaign[] {
  return state.map((c) => (c.id === id ? fn(c) : c));
}

function updateCandidate(state: Campaign[], campaignId: string, candidateId: string, fn: (x: Candidate) => Candidate): Campaign[] {
  return updateCampaign(state, campaignId, (c) => ({ ...c, candidates: c.candidates.map((x) => (x.id === candidateId ? fn(x) : x)) }));
}

type Reply = Extract<Message, { kind: "reply" }>;
type Refine = Extract<Message, { kind: "refine" }>;

function updateReply(c: Campaign, replyId: string, fn: (m: Reply) => Message): Campaign {
  return {
    ...c,
    messages: c.messages.map((m) => (m.id === replyId && m.role === "assistant" && m.kind === "reply" ? fn(m) : m)),
  };
}

function updateRefine(c: Campaign, replyId: string, fn: (m: Refine) => Message): Campaign {
  return {
    ...c,
    messages: c.messages.map((m) => (m.id === replyId && m.role === "assistant" && m.kind === "refine" ? fn(m) : m)),
  };
}

function applyScopingEvent(c: Campaign, replyId: string, event: ScopingEvent): Campaign {
  switch (event.type) {
    case "title":
      return c.title ? c : { ...c, title: event.value };
    case "field.extracting":
      return { ...c, extractingKeys: [...new Set([...c.extractingKeys, event.key])] };
    case "field.understood": {
      const next: Campaign = {
        ...c,
        fields: { ...c.fields, [event.key]: event.value },
        freshKeys: [...new Set([...c.freshKeys, event.key])],
        extractingKeys: c.extractingKeys.filter((k) => k !== event.key),
      };
      return updateReply(next, replyId, (m) => ({
        ...m,
        recap: [...m.recap.filter((r) => r.key !== event.key), { key: event.key, value: event.value }],
      }));
    }
    case "need.name":
      // A title that was only the need's name follows it (a reused need whose client changed).
      return {
        ...c,
        title: !c.title || c.title === c.need?.name ? event.value : c.title,
        need: { ...(c.need ?? emptyNeed()), name: event.value },
      };
    case "need.headline":
      return { ...c, need: { ...(c.need ?? emptyNeed()), headline: event.value } };
    case "need.line": {
      const need = c.need ?? emptyNeed();
      const line = { ...event.line, freshAt: Date.now() };
      const exists = need.lines.some((l) => l.key === line.key);
      return { ...c, need: { ...need, lines: exists ? need.lines.map((l) => (l.key === line.key ? line : l)) : [...need.lines, line] } };
    }
    case "need.targets": {
      const need = c.need ?? emptyNeed();
      const known = new Map(need.targets.map((t) => [t.id, t.checked]));
      return { ...c, need: { ...need, targets: event.targets.map((t) => (known.has(t.id) ? { ...t, checked: known.get(t.id)! } : t)) } };
    }
    case "need.experience": {
      const need = c.need ?? emptyNeed();
      // Once the recruiter moved a handle, the range is theirs.
      return need.experience && !need.experience.byAssistant ? c : { ...c, need: { ...need, experience: { ...event.range, byAssistant: true } } };
    }
    case "need.patch":
      return { ...c, need: { ...(c.need ?? emptyNeed()), ...event.patch } };
    case "challenge":
      return updateReply(c, replyId, (m) => ({ ...m, challenge: true }));
    case "choices":
      return updateReply(c, replyId, (m) => ({ ...m, choices: event.choices }));
    case "text.delta":
      return updateReply(c, replyId, (m) => ({ ...m, text: m.text + event.text, status: "streaming" }));
    case "reading": {
      const reply = c.messages.find((m) => m.id === replyId && m.role === "assistant" && m.kind === "reply");
      const userId = reply && reply.role === "assistant" && reply.kind === "reply" ? reply.replyTo : undefined;
      return { ...c, messages: c.messages.map((m) => (m.id === userId && m.role === "user" ? { ...m, reading: event.reading } : m)) };
    }
    case "done":
      return updateReply({ ...c, extractingKeys: [] }, replyId, (m) => ({ ...m, status: "done", ...(event.canon ? { canon: event.canon } : {}) }));
    case "error":
      // The portrait is never emptied by an error; the message stays in the thread.
      return updateReply({ ...c, extractingKeys: [] }, replyId, (m) => ({ ...m, status: "error" }));
    case "own.keep":
    case "own.drop":
      // The recruiter's own questions live with the recruiter (useScopingChat writes them), not in the campaign.
      return c;
  }
}

function applyRefine(c: Campaign, replyId: string): Campaign {
  const msg = c.messages.find((m): m is Refine => m.id === replyId && m.role === "assistant" && m.kind === "refine");
  if (!msg?.change || !msg.effect || msg.status !== "pending") return c;
  const { change, effect } = msg;
  const n = (c.versions.at(-1)?.n ?? 1) + 1;
  const now = Date.now();

  let fields = { ...c.fields };
  let additions = c.additions;
  if (change.kind === "add") {
    if (fields[change.key]) additions = [...additions, { key: change.key, value: change.value, at: now }];
    else fields[change.key] = change.value;
  } else if (change.kind === "replace") {
    fields[change.key] = change.value;
    additions = additions.filter((a) => a.key !== change.key);
  } else {
    if (additions.some((a) => a.key === change.key && a.value === change.value)) {
      additions = additions.filter((a) => !(a.key === change.key && a.value === change.value));
    } else {
      fields = { ...fields };
      delete fields[change.key];
    }
  }

  const candidates = [
    ...c.candidates.map((x) => {
      const match = effect.matches[x.id];
      if (match === undefined) return x;
      return { ...x, match, outAtVersion: effect.leaving.includes(x.id) ? n : x.outAtVersion };
    }),
    ...effect.arrivals,
  ];
  const next: Campaign = { ...c, fields, additions, candidates };
  const aPlayers = selectedCandidates(next).length;
  return {
    ...updateRefine(next, replyId, (m) => ({ ...m, status: "applied" })),
    versions: [
      ...c.versions,
      {
        n,
        at: now,
        origin: "assistant",
        changes: [change],
        filled: filledCount(next),
        aPlayers,
        // Arrivals come from the same pool, scored again: the number of eligible profiles does not change.
        eligible: c.eligible ?? 0,
        arrived: effect.arrivals.length,
        left: effect.leaving.length,
        before: {
          fields: c.fields,
          additions: c.additions,
          candidates: Object.fromEntries(c.candidates.map((x) => [x.id, { match: x.match, outAtVersion: x.outAtVersion }])),
          arrivals: effect.arrivals.map((x) => x.id),
        },
      },
    ],
  };
}

/** The latest change made with the assistant, while it can still be undone. */
export function undoableVersion(c: Campaign): PortraitVersion | undefined {
  const last = c.versions.at(-1);
  return last?.origin === "assistant" && last.before && !last.undoneAt ? last : undefined;
}

// Back to the portrait before the latest change: the profiles that left come back, the arrivals
// leave again, except those already approached (they stay in the campaign, as in Q10).
function undoRefine(c: Campaign): Campaign {
  const v = undoableVersion(c);
  if (!v?.before) return c;
  const { before } = v;
  const now = Date.now();
  const arrivals = new Set(before.arrivals);
  const candidates = c.candidates
    .filter((x) => !arrivals.has(x.id) || x.status === "sent" || x.status === "replied")
    .map((x) => {
      const prev = before.candidates[x.id];
      return prev ? { ...x, match: prev.match, outAtVersion: prev.outAtVersion } : x;
    });
  const next: Campaign = { ...c, fields: before.fields, additions: before.additions, candidates };
  return {
    ...next,
    versions: [
      ...c.versions.map((x) => (x.n === v.n ? { ...x, undoneAt: now, before: undefined } : x)),
      {
        n: v.n + 1,
        at: now,
        origin: "undo",
        undoes: v.n,
        changes: [],
        filled: filledCount(next),
        aPlayers: selectedCandidates(next).length,
        eligible: c.eligible ?? 0,
        arrived: v.left ?? 0,
        left: c.candidates.length - candidates.length,
      },
    ],
  };
}

function reducer(state: Campaign[], action: Action): Campaign[] {
  switch (action.type) {
    case "create":
      return [
        {
          id: action.id,
          status: "scoping",
          title: action.title,
          fields: action.fields ?? {},
          additions: [],
          freshKeys: [],
          extractingKeys: [],
          // REC-213: one greeting per campaign. Speedway: 01·0 is the greeting, the thread starts with the mission.
          messages: [
            ...(action.need ? [] : [{ id: `${action.id}-hello`, role: "assistant" as const, kind: "greeting" as const, firstName: CURRENT_USER.firstName }]),
            ...(action.intro
              ? [{ id: `${action.id}-intro`, role: "assistant" as const, kind: "reply" as const, recap: Object.entries(action.fields ?? {}).map(([key, value]) => ({ key: key as FieldKey, value: value as string })), text: action.intro, status: "done" as const, replyTo: "" }]
              : []),
          ],
          createdAt: Date.now(),
          candidates: [],
          versions: [],
          ...(action.need ? { need: action.need } : {}),
        },
        ...state,
      ];
    case "needToggleTarget":
      return updateCampaign(state, action.campaignId, (c) =>
        c.need ? { ...c, need: { ...c.need, targets: c.need.targets.map((t) => (t.id === action.targetId ? { ...t, checked: !t.checked } : t)) } } : c,
      );
    case "needSetExperience":
      return updateCampaign(state, action.campaignId, (c) =>
        c.need ? { ...c, need: { ...c.need, experience: { ...c.need.experience, min: action.min, max: action.max, byAssistant: false } } } : c,
      );
    case "needPatch":
      return updateCampaign(state, action.campaignId, (c) => ({ ...c, need: { ...(c.need ?? emptyNeed()), ...action.patch } }));
    case "campaignPatch":
      return updateCampaign(state, action.campaignId, (c) => ({ ...c, ...action.patch, id: c.id }));
    case "importCampaign":
      return state.some((c) => c.id === action.campaign.id) ? state : [...state, action.campaign];
    case "userMessage":
      return updateCampaign(state, action.campaignId, (c) => ({
        ...c,
        freshKeys: [],
        messages: [
          ...c.messages,
          { id: action.userId, role: "user", text: action.text },
          { id: action.replyId, role: "assistant", kind: "reply", recap: [], text: "", status: "reading", replyTo: action.userId },
        ],
      }));
    case "retry":
      return updateCampaign(state, action.campaignId, (c) =>
        updateReply(c, action.replyId, (m) => ({ ...m, recap: [], text: "", status: "reading" })),
      );
    case "scopingEvent":
      return updateCampaign(state, action.campaignId, (c) => applyScopingEvent(c, action.replyId, action.event));
    case "askFields":
      return updateCampaign(state, action.campaignId, (c) => ({
        ...c,
        freshKeys: [],
        focusKeys: action.keys,
        messages: [...c.messages, { id: action.replyId, role: "assistant", kind: "reply", recap: [], text: "", status: "reading", replyTo: "" }],
      }));
    case "launch":
      return updateCampaign(state, action.campaignId, (c) => ({
        ...c,
        // Speedway: the screens after launch read the 11-field fiche, derived from the need.
        ...(c.need ? { fields: fieldsFromNeed(c.need, c.fields), title: c.title ?? c.need.name } : {}),
        status: "searching",
        launchedAt: Date.now(),
        freshKeys: [],
        search: { read: 0, total: action.total },
        eligible: action.total,
        candidates: [],
      }));
    case "searchProgress":
      return updateCampaign(state, action.campaignId, (c) => ({
        ...c,
        search: c.search ? { ...c.search, read: action.read } : c.search,
        candidates: action.candidate ? [...c.candidates, action.candidate] : c.candidates,
      }));
    case "searchDone":
      return updateCampaign(state, action.campaignId, (c) => {
        const total = c.search?.total ?? c.eligible ?? 0;
        return {
          ...c,
          status: "active",
          search: undefined,
          eligible: total,
          versions: c.versions.length
            ? c.versions
            : [{ n: 1, at: c.launchedAt ?? Date.now(), origin: "launch", changes: [], filled: filledCount(c), aPlayers: c.candidates.length, eligible: total }],
        };
      });
    case "closeCampaign":
      return updateCampaign(state, action.campaignId, (c) => ({ ...c, status: "closed" }));
    case "deleteCampaign":
      return state.filter((c) => c.id !== action.campaignId);
    case "reopenCampaign":
      return updateCampaign(state, action.campaignId, (c) => ({ ...c, status: "active" }));
    case "addCandidate":
      return updateCampaign(state, action.campaignId, (c) =>
        c.candidates.some((x) => x.id === action.candidate.id) ? c : { ...c, candidates: [...c.candidates, action.candidate] },
      );
    case "removeCandidate":
      return updateCandidate(state, action.campaignId, action.candidateId, (x) => ({ ...x, removedAt: Date.now() }));
    case "restoreCandidate":
      return updateCandidate(state, action.campaignId, action.candidateId, (x) => ({ ...x, removedAt: undefined }));
    case "draftSet":
      return updateCandidate(state, action.campaignId, action.candidateId, (x) => ({
        ...x,
        draft: action.draft,
        status: x.status === "to_approach" && action.draft.status === "ready" ? "draft_ready" : x.status,
      }));
    case "draftEdit":
      return updateCandidate(state, action.campaignId, action.candidateId, (x) =>
        x.draft ? { ...x, draft: { ...x.draft, paragraphs: action.paragraphs, edited: true, reviewed: true } } : x,
      );
    case "draftReviewed":
      return updateCandidate(state, action.campaignId, action.candidateId, (x) => (x.draft ? { ...x, draft: { ...x.draft, reviewed: true } } : x));
    case "send":
      // Optimistic: the status changes at once; a failure brings it back to « Brouillon prêt ».
      return updateCandidate(state, action.campaignId, action.candidateId, (x) => ({
        ...x,
        status: "sent",
        sendFailed: false,
        conversation: { sentAt: Date.now(), sentText: action.text },
      }));
    case "sendFailed":
      return updateCandidate(state, action.campaignId, action.candidateId, (x) => ({
        ...x,
        status: x.draft ? "draft_ready" : "to_approach",
        sendFailed: true,
        conversation: undefined,
      }));
    case "replyArrived":
      return updateCandidate(state, action.campaignId, action.candidateId, (x) =>
        x.conversation
          ? {
              ...x,
              status: "replied",
              conversation: {
                ...x.conversation,
                reply: { at: Date.now(), text: action.text },
                reading: { intent: "interested", summary: "", status: "reading" },
                replyRead: false,
              },
            }
          : x,
      );
    case "readingDone":
      return updateCandidate(state, action.campaignId, action.candidateId, (x) =>
        x.conversation ? { ...x, score: x.score ?? action.score, conversation: { ...x.conversation, reading: action.reading } } : x,
      );
    case "replyRead":
      return updateCandidate(state, action.campaignId, action.candidateId, (x) =>
        x.conversation && !x.conversation.replyRead ? { ...x, conversation: { ...x.conversation, replyRead: true } } : x,
      );
    case "changeIntent":
      return updateCandidate(state, action.campaignId, action.candidateId, (x) =>
        x.conversation?.reading
          ? { ...x, conversation: { ...x.conversation, reading: { ...x.conversation.reading, intent: action.intent, summary: action.summary, corrected: true } } }
          : x,
      );
    case "setScore":
      return updateCandidate(state, action.campaignId, action.candidateId, (x) => ({ ...x, score: action.score }));
    case "refineAsk":
      return updateCampaign(state, action.campaignId, (c) => ({
        ...c,
        // A new request replaces a proposal that was not applied.
        messages: [
          ...c.messages.map((m) => (m.role === "assistant" && m.kind === "refine" && m.status === "pending" ? { ...m, status: "cancelled" as const } : m)),
          { id: action.userId, role: "user", text: action.text },
          { id: action.replyId, role: "assistant", kind: "refine", status: "reading", ...(action.mode ? { mode: action.mode } : {}), at: Date.now() },
        ],
      }));
    case "refineAdvised":
      return updateCampaign(state, action.campaignId, (c) => updateRefine(c, action.replyId, (m) => ({ ...m, status: "advised", advice: action.advice })));
    case "refinePropose":
      return updateCampaign(state, action.campaignId, (c) => ({
        ...c,
        messages: [
          ...c.messages.map((m) =>
            m.role !== "assistant" || m.kind !== "refine"
              ? m
              : m.id === action.adviceId && m.advice
                ? { ...m, advice: { ...m.advice, proposed: true } }
                : m.status === "pending"
                  ? { ...m, status: "cancelled" as const }
                  : m,
          ),
          { id: action.replyId, role: "assistant", kind: "refine", status: "pending", change: action.change, effect: action.effect, at: Date.now() },
        ],
      }));
    case "refineResult":
      return updateCampaign(state, action.campaignId, (c) =>
        updateRefine(c, action.replyId, (m) => ({ ...m, change: action.change, effect: action.effect, status: action.change ? "pending" : "nothing" })),
      );
    case "refineApply":
      return updateCampaign(state, action.campaignId, (c) => applyRefine(c, action.replyId));
    case "refineCancel":
      return updateCampaign(state, action.campaignId, (c) => updateRefine(c, action.replyId, (m) => ({ ...m, status: "cancelled" })));
    case "recomposeDrafts":
      // Mon compte or Profil entreprise changed: drafts nobody touched follow the new settings.
      return state.map((c) => ({
        ...c,
        candidates: c.candidates.map((x) =>
          x.draft && !x.draft.edited && x.draft.status === "ready" && (x.status === "draft_ready" || x.status === "to_approach")
            ? { ...x, draft: { ...x.draft, paragraphs: composeDraft(x, c) } }
            : x,
        ),
      }));
    case "refineUndo":
      return updateCampaign(state, action.campaignId, undoRefine);
    case "reset":
      return seedCampaigns();
  }
}

function load(): Campaign[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return seedCampaigns();
    const stored = JSON.parse(raw) as Campaign[];
    // Seeds added after the browser stored its campaigns (Speedway) join them once.
    const known = new Set(stored.map((c) => c.id));
    const campaigns = [...stored, ...seedCampaigns().filter((c) => LATE_SEEDS.has(c.id) && !known.has(c.id) && !isDeletedCampaign(c.id))];
    // An exchange interrupted by a reload becomes a retryable error; a draft being written is kept as is.
    return campaigns.map((c) => ({
      ...c,
      extractingKeys: [],
      messages: c.messages.map((m) => {
        if (m.role === "assistant" && m.kind === "reply" && (m.status === "reading" || m.status === "streaming")) return { ...m, status: "error" as const };
        if (m.role === "assistant" && m.kind === "refine" && m.status === "reading") return { ...m, status: "nothing" as const };
        return m;
      }),
      candidates: c.candidates.map((x) => (x.draft?.status === "writing" ? { ...x, draft: { ...x.draft, status: "ready" as const } } : x)),
    }));
  } catch {
    return seedCampaigns();
  }
}

interface StoreValue {
  campaigns: Campaign[];
  dispatch: (action: Action) => void;
}

const StoreContext = createContext<StoreValue | null>(null);

export function CampaignStoreProvider({ children }: { children: ReactNode }) {
  const [campaigns, dispatch] = useReducer(reducer, undefined, load);
  const { account, company } = useSettings();
  const draftSettings = JSON.stringify([account.tone, account.address, account.signature, account.firstName, company.pitch]);
  const firstRun = useRef(true);

  useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false;
      return;
    }
    dispatch({ type: "recomposeDrafts" });
  }, [draftSettings]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(campaigns));
    } catch {
      // Storage unavailable: the POC keeps working in memory.
    }
  }, [campaigns]);

  return <StoreContext.Provider value={{ campaigns, dispatch }}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreValue {
  const value = useContext(StoreContext);
  if (!value) throw new Error("useStore must be used inside CampaignStoreProvider");
  return value;
}

export function useCampaign(id: string | undefined): Campaign | undefined {
  return useStore().campaigns.find((c) => c.id === id);
}

export function newId(prefix = "id"): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}
