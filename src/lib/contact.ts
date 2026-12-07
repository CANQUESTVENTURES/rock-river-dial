/** Swap this address in one place. Nothing here sends mail or changes DNS. */
export const CONTACT_ADS_EMAIL = "advertise@midwestdial.com";

export const CONTACT_TOPICS = [
  "Feedback",
  "Classifieds",
  "Advertising",
  "Station removal",
  "Other",
] as const;

export type ContactTopic = (typeof CONTACT_TOPICS)[number];

export function isContactTopic(value: unknown): value is ContactTopic {
  return typeof value === "string" && (CONTACT_TOPICS as readonly string[]).includes(value);
}
