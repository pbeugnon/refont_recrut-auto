// « Faire entrer {prénom} dès mon arrivée » (sas du recruteur, maquette 47): kept for the session,
// per interview, and read by the interview screen. On by default.

const key = (interviewId: string) => `recrutauto-poc:visio-entrer:${interviewId}`;

export function autoAdmit(interviewId: string): boolean {
  try {
    return sessionStorage.getItem(key(interviewId)) !== "0";
  } catch {
    return true;
  }
}

export function setAutoAdmit(interviewId: string, on: boolean): void {
  try {
    sessionStorage.setItem(key(interviewId), on ? "1" : "0");
  } catch {
    /* private mode */
  }
}
