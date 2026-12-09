import { useId, useState } from "react";
import { Link } from "react-router-dom";
import { count, type TodoItem } from "../../domaine/accueil";
import { IconCalendar, IconPlus } from "../../../../packages/socle/web/composants/Icons";
import { IconClock } from "./icons";

// Speedway 00 · « À faire »: what waits for the recruiter, by urgency. Only the button is a link;
// the first one is filled. Six rows, then « Voir les n autres actions ».

const CAP = 6;

function Tile({ item }: { item: TodoItem }) {
  const { tile } = item;
  if (tile.kind === "count")
    return (
      <span className="ac-ic" aria-hidden="true">
        {tile.n}
      </span>
    );
  if (tile.kind === "calendar")
    return (
      <span className="ac-ic ac-ic--ink" aria-hidden="true">
        <IconCalendar />
      </span>
    );
  if (tile.kind === "clock")
    return (
      <span className="ac-ic" aria-hidden="true">
        <IconClock />
      </span>
    );
  return (
    <span className="ac-ic ac-ic--dashed" aria-hidden="true">
      <IconPlus />
    </span>
  );
}

function TodoRow({ item, first }: { item: TodoItem; first: boolean }) {
  const id = useId();
  return (
    <li className="ac-todo__row">
      <Tile item={item} />
      <span className="ac-todo__text">
        <b id={id}>{item.title}</b>
        <span className="ac-meta">{item.context}</span>
      </span>
      {/* « Lire » alone says nothing out of context: the row's title describes it. */}
      <Link to={item.to} className={first ? "ac-btn ac-btn--fill" : "ac-btn"} aria-describedby={id}>
        {item.action}
      </Link>
    </li>
  );
}

export function TodoSection({ items }: { items: TodoItem[] }) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const shown = open ? items : items.slice(0, CAP);
  const hidden = items.length - Math.min(items.length, CAP);

  return (
    <section className="ac-zone ac-todo-sec" aria-labelledby="ac-todo-t">
      <div className="ac-zone__head">
        <h2 id="ac-todo-t" className="ac-h2">
          À faire
        </h2>
        {items.length > 0 && <span className="ac-meta">{count(items.length, "action")} · par ordre d’urgence</span>}
      </div>
      {items.length ? (
        <ul className="ac-todo" id={listId}>
          {shown.map((t, i) => (
            <TodoRow key={t.key} item={t} first={i === 0} />
          ))}
        </ul>
      ) : (
        <p className="ac-empty">Rien ne vous attend pour l’instant.</p>
      )}
      {hidden > 0 && (
        <button type="button" className="ac-more" aria-expanded={open} aria-controls={listId} onClick={() => setOpen((v) => !v)}>
          {open ? "Voir moins d’actions" : hidden === 1 ? "Voir l’autre action" : `Voir les ${hidden} autres actions`}
        </button>
      )}
    </section>
  );
}
