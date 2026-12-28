"use client";

import { useEffect, useState } from "react";
import { Button, Notice } from "@/components/ui";
import { sendTest, turnOffReminders, turnOnReminders } from "./actions";

type State = "checking" | "install" | "unsupported" | "blocked" | "off" | "on";

const isIphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

async function currentState(): Promise<State> {
  if (isIphone() && !window.matchMedia("(display-mode: standalone)").matches) return "install";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "unsupported";
  if (Notification.permission === "denied") return "blocked";
  const worker = await navigator.serviceWorker.getRegistration("/");
  return (await worker?.pushManager.getSubscription()) ? "on" : "off";
}

/** The push service wants the public key as bytes. */
function keyBytes(key: string): Uint8Array<ArrayBuffer> {
  const text = atob(key.replaceAll("-", "+").replaceAll("_", "/"));
  return Uint8Array.from(text, (character) => character.charCodeAt(0));
}

const WHY: Partial<Record<State, string>> = {
  install: "To get reminders on an iPhone, first add Khata to your home screen: open it in Safari, tap Share, then Add to Home Screen. Then open it from there and come back to this page.",
  unsupported: "This browser can't show reminders. Open Khata in another browser.",
  blocked: "Notifications are blocked for Khata. Allow them in your phone or browser settings, then come back here.",
};

export function Reminders({ publicKey }: { publicKey: string }) {
  const [state, setState] = useState<State>("checking");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let here = true;
    currentState().catch(() => "unsupported" as const).then((found) => here && setState(found));
    return () => { here = false; };
  }, []);

  async function run(work: () => Promise<string>) {
    setBusy(true);
    setMessage("");
    try {
      setMessage(await work());
    } catch {
      setMessage("That didn't work. Check your connection and try again.");
    }
    setState(await currentState().catch(() => "unsupported" as const));
    setBusy(false);
  }

  const turnOn = () =>
    run(async () => {
      // Ask first, while this still counts as answering the tap.
      if ((await Notification.requestPermission()) !== "granted") return "Reminders stay off until you allow notifications.";
      await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
      const worker = await navigator.serviceWorker.ready;
      const subscription = await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
      try {
        const { endpoint, keys } = subscription.toJSON();
        await turnOnReminders({ endpoint: endpoint ?? "", keys: { p256dh: keys?.p256dh ?? "", auth: keys?.auth ?? "" } });
      } catch (error) {
        // Never leave the phone saying "on" when the app does not know about it.
        await subscription.unsubscribe();
        throw error;
      }
      return "Reminders are on for this device.";
    });

  const subscription = async () => (await navigator.serviceWorker.ready).pushManager.getSubscription();
  const turnOff = () =>
    run(async () => {
      const found = await subscription();
      if (found) {
        await turnOffReminders(found.endpoint);
        await found.unsubscribe();
      }
      return "Reminders are off for this device.";
    });
  const test = () => run(async () => sendTest((await subscription())?.endpoint ?? ""));

  return (
    <section className="grid gap-3">
      <h2 className="px-1 text-[1.0625rem] font-extrabold">Reminders</h2>
      <div className="card grid justify-items-start gap-4 px-4 py-4">
        <p className="text-ink-soft">
          {!publicKey ? "Reminders are not set up yet. The steps are in docs/SETUP.md." : (WHY[state] ?? "Get a notification before each card bill and repeating payment is due, at about 8 in the morning. It never shows amounts.")}
        </p>
        {message && <Notice>{message}</Notice>}
        {publicKey && state === "off" && <Button type="button" disabled={busy} onClick={turnOn}>{busy ? "Turning on…" : "Turn on reminders"}</Button>}
        {publicKey && state === "on" && (
          <div className="flex flex-wrap gap-3">
            <Button type="button" disabled={busy} onClick={test}>Send a test</Button>
            <Button type="button" look="plain" disabled={busy} onClick={turnOff}>Turn off</Button>
          </div>
        )}
      </div>
    </section>
  );
}
