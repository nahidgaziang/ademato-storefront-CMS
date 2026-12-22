export const minutesMessage = "Enter whole minutes from 1 to 180, or leave blank for an estimate."

export const validMinutes = (value: unknown) =>
  value === undefined ||
  value === null ||
  (typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 180)
