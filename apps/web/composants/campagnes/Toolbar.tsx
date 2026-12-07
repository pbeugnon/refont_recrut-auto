import { useEffect, useRef, useState } from "react";
import type { CampaignsSort, CampaignsState } from "../../../../modules/sourcing/domaine/base/types";
import { formatNumber } from "../../../../packages/socle/domaine/transverse/text";
import { IconSearch } from "../../../../packages/socle/web/composants/Icons";
import { MenuButton } from "../../../../packages/socle/web/composants/transverse/Menus";
import { IconChevronDown } from "./icons";
import { ME, type Counts, type ListFilters } from "./model";

// Speedway 00b · the bar above the table: search, state, owner, order. Counts follow the owner and
// the search (« Les miennes » follows the state); they are left out while the first numbers load.

const SORTS: { value: CampaignsSort; label: string; short: string }[] = [
  { value: "activity", label: "Dernière activité", short: "dernière activité" },
  { value: "created", label: "Date de création", short: "date de création" },
  { value: "title", label: "Titre, de A à Z", short: "titre" },
];

const SEARCH_DELAY = 150;

interface Props {
  filters: ListFilters;
  counts?: Counts;
  onSearch: (q: string) => void;
  onState: (state: CampaignsState) => void;
  onOwner: (owner: string) => void;
  onSort: (sort: CampaignsSort) => void;
}

function withCount(label: string, n: number | undefined): string {
  return n === undefined ? label : `${label} · ${formatNumber(n)}`;
}

export function Toolbar({ filters, counts, onSearch, onState, onOwner, onSort }: Props) {
  // The field answers at once; the table follows 150 ms after the last key.
  const [text, setText] = useState(filters.q);
  const sent = useRef(filters.q);
  useEffect(() => {
    // A search changed from elsewhere (« Effacer la recherche », back button).
    if (filters.q !== sent.current) {
      sent.current = filters.q;
      setText(filters.q);
    }
  }, [filters.q]);
  useEffect(() => {
    if (text === sent.current) return;
    const t = setTimeout(() => {
      sent.current = text;
      onSearch(text);
    }, SEARCH_DELAY);
    return () => clearTimeout(t);
  }, [text, onSearch]);

  const states: { value: CampaignsState; label: string; n?: number }[] = [
    { value: "all", label: "Tous", n: counts?.all },
    { value: "live", label: "En cours", n: counts?.live },
    { value: "closed", label: "Terminés", n: counts?.closed },
  ];
  const sort = SORTS.find((s) => s.value === filters.sort) ?? SORTS[0];

  return (
    <div className="cp-toolbar">
      <label className="cp-search">
        <IconSearch />
        <span className="sr-only">Rechercher un projet</span>
        <input
          type="search"
          value={text}
          placeholder="Poste, ville, compétence…"
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape" && text) {
              e.preventDefault();
              e.stopPropagation();
              setText("");
              sent.current = "";
              onSearch("");
            }
          }}
        />
      </label>
      <div className="cp-filters">
        <div role="group" aria-label="Filtrer par état" className="cp-tabs">
          {states.map((s) => (
            <button key={s.value} type="button" className="cp-tab" aria-pressed={filters.state === s.value} onClick={() => onState(s.value)}>
              {withCount(s.label, s.n)}
            </button>
          ))}
        </div>
        <div role="group" aria-label="Responsable" className="cp-tabs">
          <button type="button" className="cp-tab" aria-pressed={filters.owner === ME} onClick={() => onOwner(ME)}>
            {withCount("Les miens", counts?.mine)}
          </button>
          <button type="button" className="cp-tab" aria-pressed={filters.owner === "all"} onClick={() => onOwner("all")}>
            Toute l’équipe
          </button>
        </div>
      </div>
      <span className="cp-toolbar__space" />
      <MenuButton
        label={
          <>
            Trier : {sort.short}
            <IconChevronDown />
          </>
        }
        className="cp-sort"
        menuLabel="Trier les projets"
        radio
        align="end"
        items={SORTS.map((s) => ({ key: s.value, label: s.label, checked: s.value === filters.sort, onSelect: () => onSort(s.value) }))}
      />
    </div>
  );
}
