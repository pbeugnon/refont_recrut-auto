import type { ClientFacts } from "../../../domaine/data/meeting";
import { CURRENT_USER } from "../../../../../packages/socle/domaine/data/user";
import { useBaseClient, useBaseStatus } from "../../../../sourcing/web/lib/base/client";
import { clientCardText, factsOfBase } from "../../../domaine/reunion/text";
import { fold } from "../../../../../packages/socle/domaine/transverse/text";

// Speedway 01c « Ce que l’on sait déjà du client »: the client account in the Speedway base (sector,
// client since, missions with the agency, latest scoping and with whom). A fact the base lacks, or
// the whole card without the base, comes from the demo agenda (data/meeting.ts).

export function ClientCard({ client, known }: { client: string; known: ClientFacts | undefined }) {
  const { status } = useBaseStatus();
  const remote = useBaseClient(status ? client : null);
  // The query keeps the previous client while the next one loads: only this client's account counts.
  const account = remote.data && !remote.error && fold(remote.data.name) === fold(client) ? remote.data : undefined;
  const waiting = status === undefined || (!!status && remote.loading && !account);
  const base = account ? factsOfBase(account) : undefined;
  const text = clientCardText(client, base, known, CURRENT_USER.organization);

  return (
    <section className="rc-card" aria-labelledby="rc-client-t" aria-busy={waiting || undefined}>
      <h2 id="rc-client-t" className="rc-h2">
        Ce que l’on sait déjà du client
      </h2>
      {waiting ? (
        <>
          <span className="skeleton rc-skel" aria-hidden="true" />
          <span className="skeleton rc-skel rc-skel--short" aria-hidden="true" />
        </>
      ) : (
        <>
          <span className="rc-read">{text.headline}</span>
          {text.detail && <span className="rc-note">{text.detail}</span>}
        </>
      )}
    </section>
  );
}
