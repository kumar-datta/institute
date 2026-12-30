const HOUR_MS = 60 * 60 * 1000;

/**
 * Runs once when the site starts: makes monthly charges and reminders, then
 * checks every hour. Emails go out by themselves only in live mode. In test
 * mode the admin sends them from the Reminders list.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { sendMonthlyReminders } = await import("./lib/reminders");
  const { emailSetup } = await import("./lib/notifications");
  const { queueReminderEmails, sendQueuedEmails } = await import("./lib/reminder-email");
  const { markRecordingStarted } = await import("./lib/activity");
  await markRecordingStarted().catch((err) => console.error("Activity records failed:", err));
  const run = async () => {
    try {
      const count = await sendMonthlyReminders();
      if (count > 0) console.log(`Fee reminders made: ${count}`);
      if (emailSetup().mode === "live") await queueReminderEmails({ retry: false });
      await sendQueuedEmails();
    } catch (err) {
      console.error("Fee reminders failed:", err);
    }
  };
  setTimeout(run, 5000);
  setInterval(run, HOUR_MS);
}
