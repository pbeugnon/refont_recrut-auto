import { useId } from "react";
import { Link } from "react-router-dom";
import type { Agenda, AgendaRow } from "../../domaine/accueil";

// Speedway 00 · « Aujourd’hui »: the next interview in a peach card, the rest of the day, tomorrow.

const iso = (ts: number) => new Date(ts).toISOString();

function Row({ row }: { row: AgendaRow }) {
  return (
    <li className="ac-ev">
      <span className="ac-ev__when">
        {row.day && <span className="ac-ev__day">{row.day}</span>}
        {row.time && row.at !== undefined && <time dateTime={iso(row.at)}>{row.time}</time>}
      </span>
      <span className="ac-ev__what">
        <b className={row.quiet ? "ac-ev__title ac-ev__title--quiet" : "ac-ev__title"}>{row.title}</b>
        {row.context && <span className="ac-meta">{row.context}</span>}
      </span>
    </li>
  );
}

export function TodaySection({ agenda }: { agenda: Agenda }) {
  const { next } = agenda;
  const nameId = useId();
  return (
    <section className="ac-zone ac-day" aria-labelledby="ac-day-t">
      <div className="ac-zone__head">
        <h2 id="ac-day-t" className="ac-h2">
          Aujourd’hui
        </h2>
        <Link to="/rendez-vous" className="ac-link">
          Tous les rendez-vous
        </Link>
      </div>
      {next && (
        <div className="ac-next">
          <span className="ac-next__kicker">
            {next.lead}
            {next.time && <time dateTime={iso(next.start)}>{next.time}</time>}
          </span>
          <span className="ac-next__who">
            <b className="ac-next__name" id={nameId}>
              {next.name}
            </b>
            <span className="ac-next__ctx">{next.context}</span>
          </span>
          <Link to={next.to} className="ac-next__btn" aria-describedby={nameId}>
            {next.action}
          </Link>
        </div>
      )}
      <ul className="ac-agenda">
        {[...agenda.today, ...agenda.tomorrow].map((row) => (
          <Row key={row.key} row={row} />
        ))}
      </ul>
    </section>
  );
}
