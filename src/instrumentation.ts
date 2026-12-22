// Start the local queue even when nobody opens the dashboard after a restart.
export async function register() {
  if (
    process.env.NEXT_RUNTIME === "nodejs" &&
    process.env.NEXT_PHASE !== "phase-production-build"
  ) {
    const { getPayload } = await import("payload")
    const { default: config } = await import("@payload-config")
    const { startDelivery } = await import("./cache/worker")
    startDelivery(await getPayload({ config, cron: true }))
  }
}
