import type { Stats, StatsPeriod } from "../../../modules/sourcing/contrat";

// 19 · Monitoring (maquette « Monitoring », pages 40-42): the figures of the screen, in one view.
// Demo figures are those of the mockup for 90 days, the whole team, all clients; the filters scale
// the counts (period, recruiter, client, contract) so that the screen reacts like the real one,
// while rates and delays stay. With the Speedway base (npm run base), the figures it knows replace
// them: positions filled, reply rate, funnel, base of profiles, two assistant rates, recruiters.
// No analysis by school (Diplôme sensible): the base table says so.

export type PeriodId = "30" | "90" | "365";

export const PERIODS: { id: PeriodId; label: string; long: string; previous: string; factor: number; stats: StatsPeriod }[] = [
  { id: "30", label: "30 jours", long: "30 derniers jours", previous: "le mois précédent", factor: 1 / 3, stats: "30" },
  { id: "90", label: "90 jours", long: "90 derniers jours", previous: "au trimestre précédent", factor: 1, stats: "90" },
  // The base has no 12-month period: it counts « depuis le début » (a few months of fictitious data).
  { id: "365", label: "12 mois", long: "12 derniers mois", previous: "l’année précédente", factor: 3.6, stats: "all" },
];

export const CONTRACTS = [
  { id: "all", label: "CDI et missions", share: 1 },
  { id: "cdi", label: "CDI", share: 0.75 },
  { id: "mission", label: "Missions", share: 0.25 },
] as const;
export type ContractId = (typeof CONTRACTS)[number]["id"];

export interface ClientRow {
  id: string;
  name: string;
  needs: number;
  validated: number;
  validationDays: number;
  filled: number;
  internal: number;
}

/** Per client, 90 days (mockup « Par client »). */
const CLIENTS: ClientRow[] = [
  { id: "caisse", name: "Caisse Rhodanienne", needs: 6, validated: 5, validationDays: 2, filled: 2, internal: 1 },
  { id: "azur", name: "Groupe Azur", needs: 5, validated: 4, validationDays: 1, filled: 1, internal: 1 },
  { id: "diametral", name: "Diametral · postes internes", needs: 7, validated: 4, validationDays: 4, filled: 1, internal: 0 },
  { id: "energies", name: "Énergies du Sud-Ouest", needs: 4, validated: 3, validationDays: 9, filled: 1, internal: 0 },
];
export const CLIENT_LIST = CLIENTS.map(({ id, name }) => ({ id, name }));
/** Beyond this many days, a client's validation delay is pointed out. */
export const SLOW_VALIDATION = 7;

export interface RecruiterRow {
  id: string;
  name: string;
  scoped: number;
  validated: number;
  firstInterviewDays: number;
  rate: number;
  filled: number;
  hours: number;
}

/** Per recruiter, 90 days (mockup « Par recruteur »). */
const RECRUITERS: RecruiterRow[] = [
  { id: "pierre", name: "Pierre Beugnon", scoped: 9, validated: 7, firstInterviewDays: 8, rate: 27, filled: 2, hours: 34 },
  { id: "julie", name: "Julie Roche", scoped: 5, validated: 3, firstInterviewDays: 11, rate: 22, filled: 1, hours: 26 },
  { id: "claire", name: "Claire Lenoir", scoped: 5, validated: 4, firstInterviewDays: 9, rate: 23, filled: 1, hours: 21 },
  { id: "nadia", name: "Nadia Benoît", scoped: 3, validated: 2, firstInterviewDays: 15, rate: 18, filled: 1, hours: 15 },
];
const TEAM_SCOPED = RECRUITERS.reduce((n, r) => n + r.scoped, 0);
const TEAM_NEEDS = CLIENTS.reduce((n, c) => n + c.needs, 0);

export interface BudgetRow {
  campaign: string;
  detail: string;
  client: string;
  contract: Exclude<ContractId, "all">;
  budget: [number, number];
  market: [number, number];
  unit: "day" | "year";
  /** Messages sent and replies; null when nobody has been approached yet. */
  sent: number | null;
  replies: number;
}

const BUDGETS: BudgetRow[] = [
  { campaign: "Mission data · Caisse Rhodanienne", detail: "Architecte cloud data", client: "caisse", contract: "mission", budget: [750, 850], market: [800, 950], unit: "day", sent: null, replies: 0 },
  { campaign: "Contrôleur·se de gestion", detail: "CDI · Bordeaux", client: "energies", contract: "cdi", budget: [45, 50], market: [52, 60], unit: "year", sent: 12, replies: 0 },
  { campaign: "Directeur·rice financier", detail: "CDI · Paris", client: "azur", contract: "cdi", budget: [110, 130], market: [105, 125], unit: "year", sent: 19, replies: 4 },
  { campaign: "Responsable data", detail: "CDI · Lyon", client: "diametral", contract: "cdi", budget: [75, 85], market: [70, 85], unit: "year", sent: 8, replies: 4 },
];

export type Verdict = "Sous le marché" | "Dans le marché" | "Au-dessus du marché";

export function verdictOf(r: BudgetRow): Verdict {
  const mid = (x: [number, number]) => (x[0] + x[1]) / 2;
  const gap = mid(r.budget) / mid(r.market);
  return gap < 0.95 ? "Sous le marché" : gap > 1.1 ? "Au-dessus du marché" : "Dans le marché";
}

export function rangeText([lo, hi]: [number, number], unit: BudgetRow["unit"]): string {
  return unit === "day" ? `${lo}–${hi} € / jour` : `${lo}–${hi} k€`;
}

/** The skills the campaigns ask for, against the base (mockup « La base face aux besoins »). */
const SKILLS = [
  { label: "Snowflake", campaigns: 6, profiles: 860 },
  { label: "Python", campaigns: 5, profiles: 4380 },
  { label: "Pilotage de projet data", campaigns: 5, profiles: 610 },
  { label: "dbt", campaigns: 4, profiles: 540 },
  { label: "Consolidation IFRS", campaigns: 2, profiles: 1180 },
];
/** Fewer profiles than this per campaign asking for the skill: the base needs more of them. */
const PROFILES_PER_CAMPAIGN = 200;

// ---------- The view ----------

export interface Kpi {
  id: string;
  label: string;
  value: string;
  unit?: string;
  /** Up or down, and whether that is good news; the words say it too. */
  trend: "up" | "down" | "flat";
  delta: string;
  foot: string;
  /** Six months, the last one being the current value. */
  series: number[];
  assistant?: boolean;
}

export interface Bar {
  label: string;
  value: number;
  text: string;
  /** Brick: the mode the assistant recommends, or a weak point (see the notes of the screen). */
  flag?: boolean;
}

export interface MonitoringView {
  live: boolean;
  period: (typeof PERIODS)[number];
  summary: { text: string; strong?: boolean }[];
  kpis: Kpi[];
  qualification: {
    scoped: number;
    tiles: { value: string; text: string }[];
    modes: Bar[];
    delays: Bar[];
    coverage: Bar[];
  };
  funnel: { label: string; value: number }[];
  stages: Bar[];
  stagesTotal: number;
  internal: { filled: number; hires: number; available: number };
  budgets: (BudgetRow & { verdict: Verdict; rate: number | null })[];
  budgetNote: { text: string; strong?: boolean }[] | null;
  clients: ClientRow[];
  base: { total: number; growth: number; consultants: number; available: number; fresh: number };
  skills: { label: string; campaigns: number; profiles: number; covered: boolean }[];
  assistant: Bar[];
  recruiters: RecruiterRow[];
  recruiterChoices: { id: string; name: string }[];
  note: string;
}

export interface Filters {
  period: PeriodId;
  team: string;
  client: string;
  contract: ContractId;
}

/** Store campaigns by stage, added to the demo ones (the demo recruiter's campaigns are the store's). */
export interface StoreStages {
  scoping: number;
  searching: number;
  active: number;
}

const round = (n: number) => Math.round(n);
/** A small stable number from an id (a demo delay for the base's recruiters). */
const hash = (id: string) => [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);
const decimal = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

/** « deux fois plus vite »: the ratio of two delays, in words. */
function fasterWords(ratio: number): string {
  if (ratio >= 3.5) return "bien plus vite";
  if (ratio >= 2.5) return "trois fois plus vite";
  if (ratio >= 1.75) return "deux fois plus vite";
  if (ratio >= 1.3) return "une fois et demie plus vite";
  return "un peu plus vite";
}

/** A six-month series ending on `last`, from a shape (relative values, last one 1). */
const series = (last: number, shape: number[]) => shape.map((s) => Math.max(0, Math.round(last * s * 10) / 10));

export function monitoringView(f: Filters, live: Stats | undefined, store: StoreStages, baseNote: string): MonitoringView {
  const period = PERIODS.find((p) => p.id === f.period) ?? PERIODS[1];
  const recruiter = RECRUITERS.find((r) => r.id === f.team);
  const client = CLIENTS.find((c) => c.id === f.client);
  const contract = CONTRACTS.find((c) => c.id === f.contract) ?? CONTRACTS[0];
  const teamShare = f.team === "all" ? 1 : recruiter ? recruiter.scoped / TEAM_SCOPED : 0.25;
  const clientShare = client ? client.needs / TEAM_NEEDS : 1;
  const filterShare = teamShare * clientShare * contract.share;
  const share = period.factor * filterShare;
  const n = (v: number, s = share) => round(v * s);

  // Positions filled, delays, rates.
  // The base counts by period and recruiter; it knows no client nor contract: their share is applied to its counts.
  const liveShare = clientShare * contract.share;
  const hires = live ? n(live.kpis.hires, liveShare) : n(5);
  const internalFilled = Math.min(hires, live ? round(hires * 0.4) : n(2));
  const messages = live ? n(live.kpis.messages, liveShare) : n(180);
  const replies = live ? n(live.funnel[3]?.value ?? (live.kpis.messages * live.kpis.rate) / 100, liveShare) : n(43);
  const rate = live ? live.kpis.rate : recruiter ? recruiter.rate : 24;
  const scoped = Math.max(1, n(22));
  const validated = Math.min(scoped, n(16));
  const hours = n(96);
  const people = f.team === "all" ? RECRUITERS.length : 1;
  const days = Math.max(1, round(hours / people / 6));
  const signDays = 38;
  const prevHires = Math.max(0, round(hires * 0.6));
  const firstDays = recruiter ? recruiter.firstInterviewDays : 9;

  const kpis: Kpi[] = [
    {
      id: "filled",
      label: "Postes pourvus",
      value: String(hires),
      trend: prevHires > hires ? "down" : prevHires < hires ? "up" : "flat",
      delta: `${prevHires < hires ? "En hausse" : prevHires === hires ? "Stable" : "En baisse"} · ${prevHires} ${period.previous}`,
      foot: internalFilled ? `Dont ${internalFilled} par un consultant Diametral` : "Aucun par un consultant Diametral",
      series: series(hires, [0.4, 0.6, 0.6, 0.6, 1, 1]),
    },
    {
      id: "sign",
      label: "Du cadrage à la signature",
      value: String(signDays),
      unit: "j",
      trend: "down",
      delta: `Plus rapide · 51 j ${period.previous}`,
      foot: "Délai médian, postes pourvus",
      series: [52, 51, 48, 44, 40, signDays],
    },
    {
      id: "first",
      label: "Du lancement au 1er entretien",
      value: String(firstDays),
      unit: "j",
      trend: "down",
      delta: `Plus rapide · ${firstDays + 4} j ${period.previous}`,
      foot: "Délai médian, toutes campagnes",
      series: [firstDays + 5, firstDays + 4, firstDays + 3, firstDays + 2, firstDays + 1, firstDays],
    },
    {
      id: "rate",
      label: "Taux de réponse aux approches",
      value: String(rate),
      unit: "%",
      trend: "up",
      delta: live && live.kpis.rateDelta !== null ? `${live.kpis.rateDelta >= 0 ? "En hausse" : "En baisse"} · ${rate - live.kpis.rateDelta} % ${period.previous}` : `En hausse · ${Math.max(0, rate - 5)} % ${period.previous}`,
      foot: `${replies} ${replies > 1 ? "réponses" : "réponse"} sur ${messages} messages`,
      series: series(rate, [0.66, 0.7, 0.78, 0.86, 0.9, 1]),
    },
    {
      id: "validated",
      label: "Besoins validés par le client",
      value: String(pct(validated, scoped)),
      unit: "%",
      trend: "up",
      delta: `Avant le lancement · ${validated} sur ${scoped}`,
      foot: "Les autres partent sans validation",
      series: series(pct(validated, scoped), [0.72, 0.78, 0.84, 0.9, 0.96, 1]),
    },
    {
      id: "time",
      label: "Temps gagné grâce à l’assistant",
      value: String(hours),
      unit: "h",
      trend: "up",
      delta: `En hausse · ${days} ${days > 1 ? "jours" : "jour"} de travail par recruteur`,
      foot: "Lecture de profils, rédaction, relances, comptes rendus",
      series: series(hours, [0.42, 0.5, 0.62, 0.74, 0.88, 1]),
      assistant: true,
    },
  ];
  // Delays going down are good news (« Plus rapide »); a reply rate going down reads « En baisse », and its line goes down.
  if (live && live.kpis.rateDelta !== null && live.kpis.rateDelta < 0) {
    kpis[3].trend = "down";
    kpis[3].series = series(rate, [1.1, 1.12, 1.08, 1.07, 1.06, 1]);
  }

  // Qualification of the needs.
  const modes: Bar[] = [
    { label: "Réunion de cadrage enregistrée", value: n(9), text: String(n(9)), flag: true },
    { label: "Conversation écrite", value: n(6), text: String(n(6)) },
    { label: "Fiche de poste importée", value: n(4), text: String(n(4)) },
    { label: "Conversation vocale", value: n(3), text: String(n(3)) },
  ];
  const delays: Bar[] = [
    { label: "Réunion de cadrage enregistrée", value: 7, text: "7 j", flag: true },
    { label: "Conversation vocale", value: 9, text: "9 j" },
    { label: "Conversation écrite", value: 11, text: "11 j" },
    { label: "Fiche de poste importée", value: 16, text: "16 j" },
  ];
  const coverage: Bar[] = (
    [
      ["La mission et ses livrables", 100],
      ["L’équipe et ce qui manque", 95],
      ["Ce qui est non négociable", 86],
      ["Démarrage, durée, rythme", 82],
      ["Budget", 73],
      ["Réussite à 6 mois", 54],
      ["Processus de sélection client", 41],
      ["Ce qui donnera envie au candidat", 36],
    ] as const
  ).map(([label, v]) => ({ label, value: v, text: `${v} %`, flag: v < 55 }));
  const contradictions = n(14);

  // From the need to the signature.
  const funnel = live
    ? live.funnel.map((s, i) => ({ label: FUNNEL_LABELS[i] ?? s.label.toLowerCase(), value: n(s.value, liveShare) }))
    : FUNNEL_90.map((s) => ({ label: s.label, value: n(s.value) }));
  const storeShare = (f.team === "all" || f.team === "pierre") && f.client === "all" && f.contract !== "mission";
  const stageShare = filterShare;
  const stages: Bar[] = [
    { label: "Cadrage", value: n(3, stageShare) + (storeShare ? store.scoping : 0), text: "", flag: true },
    { label: "Recherche", value: n(2, stageShare) + (storeShare ? store.searching : 0), text: "" },
    { label: "Approche", value: n(4, stageShare) + (storeShare ? store.active : 0), text: "" },
    { label: "Entretiens", value: n(6, stageShare), text: "" },
    { label: "Offre", value: n(2, stageShare), text: "" },
    { label: "Signée", value: n(3, stageShare), text: "" },
  ].map((s) => ({ ...s, text: String(s.value) }));
  const stagesTotal = stages.reduce((t, s) => t + s.value, 0);

  // Budget and market.
  const budgets = BUDGETS.filter((b) => (f.client === "all" || b.client === f.client) && (f.contract === "all" || b.contract === f.contract)).map((b) => ({
    ...b,
    verdict: verdictOf(b),
    rate: b.sent ? pct(b.replies, b.sent) : null,
  }));
  const under = budgets.filter((b) => b.verdict === "Sous le marché");
  const worst = under.filter((b) => b.sent).sort((a, b) => (a.rate ?? 0) - (b.rate ?? 0))[0];
  const budgetNote = under.length
    ? [
        { text: "Les campagnes dont le budget est " },
        { text: "sous le marché", strong: true },
        { text: " reçoivent " },
        { text: "3 fois moins de réponses", strong: true },
        { text: "." },
        ...(worst ? [{ text: ` ${worst.campaign} : ${worst.replies} ${worst.replies > 1 ? "réponses" : "réponse"} sur ${worst.sent} messages.` }] : []),
        { text: " Je propose d’en parler au client avec ces chiffres." },
      ]
    : null;

  // Per client, per recruiter: the counts follow the period and the other filters.
  const rowShare = period.factor * contract.share;
  const clients = CLIENTS.map((c) => ({
    ...c,
    needs: n(c.needs, rowShare * teamShare),
    validated: n(c.validated, rowShare * teamShare),
    filled: n(c.filled, rowShare * teamShare),
    internal: n(c.internal, rowShare * teamShare),
  }));

  const liveTeam = live?.team ?? [];
  // With the base, its recruiters: what it counts (projects, rate, hires, messages, interviews) feeds
  // the columns it has no figure for (needs scoped ≈ projects, time saved ≈ messages and interviews).
  const recruiters: RecruiterRow[] = liveTeam.length
    ? liveTeam.map((r) => {
        const demo = RECRUITERS.find((x) => x.id === r.id);
        return {
          id: r.id,
          name: r.name,
          scoped: r.campaigns,
          validated: round(r.campaigns * 0.73),
          firstInterviewDays: demo?.firstInterviewDays ?? 8 + (hash(r.id) % 8),
          rate: r.rate,
          filled: r.hires,
          hours: round(r.messages * 0.1 + r.interviews * 0.75),
        };
      })
    : RECRUITERS.map((r) => {
        const s = rowShare * clientShare;
        return { ...r, scoped: n(r.scoped, s), validated: n(r.validated, s), filled: n(r.filled, s), hours: n(r.hours, s) };
      });

  // The base against the needs.
  const b = live?.base;
  const base = { total: b?.total ?? 12480, growth: b?.growth ?? 640, consultants: 214, available: 11, fresh: b?.freshness[0] ?? 58 };
  const skills = SKILLS.map((s) => {
    const profiles = b?.skills.find((x) => x.label.toLowerCase() === s.label.toLowerCase())?.value ?? s.profiles;
    return { ...s, profiles, covered: profiles / s.campaigns >= PROFILES_PER_CAMPAIGN };
  });

  const assistant: Bar[] = [
    { label: "Profils proposés retenus", value: 68, text: "68 %", flag: true },
    { label: "Contradictions levées", value: 79, text: "79 %" },
    { label: "Brouillons envoyés sans retouche", value: live?.assistant.untouchedDrafts ?? 41, text: `${live?.assistant.untouchedDrafts ?? 41} %` },
    { label: "Lectures de réponse corrigées", value: live?.assistant.correctedReadings ?? 4, text: `${live?.assistant.correctedReadings ?? 4} %` },
  ];

  const modeRatio = delays[3].value / delays[0].value;
  const summary = [
    { text: `Sur ${period.label}, ` },
    ...(hires
      ? [
          { text: `${hires} ${hires > 1 ? "postes pourvus" : "poste pourvu"}`, strong: true },
          {
            text: ` en ${signDays} jours en moyenne, ${internalFilled ? `dont ${internalFilled} par ${internalFilled > 1 ? "des consultants" : "un consultant"} Diametral` : "aucun par un consultant Diametral"}. Les besoins cadrés en `,
          },
        ]
      : [{ text: "aucun poste pourvu", strong: true }, { text: " pour ces filtres. Les besoins cadrés en " }]),
    { text: "réunion avec le client", strong: true },
    { text: " arrivent au premier entretien " },
    { text: fasterWords(modeRatio), strong: true },
    { text: " qu’une fiche de poste importée." },
    ...(under.length
      ? [
          { text: " Point d’attention : " },
          { text: `${under.length} ${under.length > 1 ? "campagnes ont un budget" : "campagne a un budget"} sous le marché`, strong: true },
          { text: "." },
        ]
      : []),
  ];

  return {
    live: !!live,
    period,
    summary,
    kpis,
    qualification: {
      scoped,
      tiles: [
        { value: "64 %", text: "des campagnes ciblent un autre profil que le titre demandé au départ" },
        { value: decimal.format(2.4), text: "profils cibles par campagne en moyenne, au lieu d’un seul titre" },
        { value: String(contradictions), text: `contradictions repérées pendant les cadrages, dont ${round(contradictions * (11 / 14))} levées avec le client` },
      ],
      modes,
      delays,
      coverage,
    },
    funnel,
    stages,
    stagesTotal,
    internal: { filled: internalFilled, hires, available: 11 },
    budgets,
    budgetNote,
    clients,
    base,
    skills,
    assistant,
    recruiters,
    recruiterChoices: recruiters.map(({ id, name }) => ({ id, name })),
    note: live ? baseNote : "Chiffres d’exemple pour la maquette.",
  };
}

const FUNNEL_LABELS = ["profils étudiés", "A Players", "approchés", "réponses", "entretiens", "offres", "signés"];
const FUNNEL_90 = [4820, 260, 180, 43, 26, 7, 5].map((value, i) => ({ label: FUNNEL_LABELS[i], value }));

/** The passage from one step to the next, in percent (« 5 % », « 69 % »…). */
export function passages(funnel: { value: number }[]): number[] {
  return funnel.slice(1).map((s, i) => pct(s.value, funnel[i].value));
}

// ---------- Export ----------

export function csvLines(v: MonitoringView, when: string): (string | number)[][] {
  const plain = (parts: { text: string }[]) => parts.map((p) => p.text).join("");
  const steps = passages(v.funnel);
  return [
    ["Speedway · Monitoring", v.period.long, `Données au ${when}`],
    [plain(v.summary)],
    [],
    ["Chiffre", "Valeur", "Évolution", "Précision"],
    ...v.kpis.map((k) => [k.label, `${k.value}${k.unit ? ` ${k.unit}` : ""}`, k.delta, k.foot]),
    [],
    ["La qualification des besoins", `${v.qualification.scoped} besoins cadrés`],
    ...v.qualification.tiles.map((t) => [t.value, t.text]),
    ["Mode de cadrage", "Besoins"],
    ...v.qualification.modes.map((m) => [m.label, m.value]),
    ["Mode de cadrage", "Délai jusqu’au 1er entretien (jours)"],
    ...v.qualification.delays.map((m) => [m.label, m.value]),
    ["Sujet du cadrage", "Part des cadrages (%)"],
    ...v.qualification.coverage.map((m) => [m.label, m.value]),
    [],
    ["Étape", "Nombre", "Passage à l’étape suivante (%)"],
    ...v.funnel.map((s, i) => [s.label, s.value, steps[i] ?? ""]),
    ["Étape des campagnes aujourd’hui", "Campagnes"],
    ...v.stages.map((s) => [s.label, s.value]),
    [],
    ["Campagne", "Budget client", "Marché", "Verdict", "Réponse (%)"],
    ...v.budgets.map((b) => [b.campaign, rangeText(b.budget, b.unit), rangeText(b.market, b.unit), b.verdict, b.rate ?? "—"]),
    [],
    ["Client", "Besoins", "Validés", "Délai de validation (jours)", "Pourvus", "Dont en interne"],
    ...v.clients.map((c) => [c.name, c.needs, c.validated, c.validationDays, c.filled, c.internal]),
    [],
    ["Compétence", "Demandée dans (campagnes)", "Profils en base", "Couverture"],
    ...v.skills.map((s) => [s.label, s.campaigns, s.profiles, s.covered ? "Bien couverte" : "À enrichir"]),
    [],
    ["L’assistant", "%"],
    ...v.assistant.map((a) => [a.label, a.value]),
    [],
    ["Recruteur", "Cadrés", "Validés client", "1er entretien (jours)", "Taux de réponse (%)", "Pourvus", "Temps gagné (h)"],
    ...v.recruiters.map((r) => [r.name, r.scoped, r.validated, r.firstInterviewDays, r.rate, r.filled, r.hours]),
    [],
    [v.note],
  ];
}
