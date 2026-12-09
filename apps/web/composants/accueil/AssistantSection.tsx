import { Link } from "react-router-dom";
import type { FeedItem } from "../../domaine/accueil";

// Speedway 00 · « Fait pour vous depuis hier »: the only brick block of the page, since it lists
// what the assistant did (searches, replies read, reports and letters written, follow-ups sent).

export function AssistantSection({ items }: { items: FeedItem[] }) {
  return (
    <section className="ac-zone ac-ai" aria-labelledby="ac-ai-t">
      <div className="ac-ai__head">
        <span className="avatar-r avatar-r--28" aria-hidden="true">
          r
        </span>
        <h2 id="ac-ai-t" className="ac-h2 ac-h2--small">
          Fait pour vous depuis hier
        </h2>
      </div>
      {items.length ? (
        <ul className="ac-feed">
          {items.map((f) => (
            <li key={f.key} className="ac-f">
              <i aria-hidden="true" />
              <span>{f.text}</span>
              <time className="ac-meta" dateTime={new Date(f.at).toISOString()}>
                {f.when}
              </time>
            </li>
          ))}
        </ul>
      ) : (
        <p className="ac-feed__empty ac-meta">Rien de nouveau depuis hier.</p>
      )}
      <Link to="/monitoring" className="ac-link ac-ai__link">
        Voir l’activité de la semaine
      </Link>
    </section>
  );
}
