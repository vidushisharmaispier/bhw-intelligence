/** Where you are with a thread. Set on the thread page or with the buttons on the Priority page. */
export const STATUSES = ["new", "reviewed", "saved", "ready", "replied", "dismissed"] as const;
export type Status = (typeof STATUSES)[number];
