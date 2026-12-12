// Runs once when the server starts. Starts the Slack timer that picks up the daily BHW file by itself.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { startSlackTimer } = await import("@/modules/slack/timer");
  startSlackTimer();
}
