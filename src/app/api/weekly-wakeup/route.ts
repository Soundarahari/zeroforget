import { handleSchedule } from "@vercel/schedules";

export const POST = handleSchedule(async (metadata) => {
  console.log(
    `[ZeroForget Weekly Wakeup] ${metadata.name} run ${metadata.executionId} at ${metadata.scheduledAt.toISOString()}`
  );
});
