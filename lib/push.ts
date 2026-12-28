import "server-only";
import { sendNotification } from "web-push";
import type { Send } from "./data/reminders";

/** Null until the three VAPID settings are filled in. */
export function pushSender(): Send | null {
  const { VAPID_PRIVATE_KEY: privateKey, NEXT_PUBLIC_VAPID_PUBLIC_KEY: publicKey, VAPID_SUBJECT: subject } = process.env;
  if (!privateKey || !publicKey || !subject) return null;
  return async (device, message) => {
    try {
      await sendNotification(device, JSON.stringify(message), { vapidDetails: { subject, publicKey, privateKey }, TTL: 12 * 60 * 60, timeout: 10_000 });
      return "sent";
    } catch (error) {
      const status = (error as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) return "gone";
      // Only the status: the full error holds the device's private address.
      console.error("A reminder was not accepted", status ?? "no answer");
      return "failed";
    }
  };
}
