// Keep this entry point separate from the repeatable development import.
// It inherits the importer's dry-run default and administrator checks.
process.env.JOURNAL_STAGING_SEED = "1"
await import("./import-journal")
export {}
