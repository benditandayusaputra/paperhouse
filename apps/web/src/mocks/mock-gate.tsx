"use client";

import { useEffect, useState, type ReactNode } from "react";
import { worker } from "./browser";

let starting: Promise<unknown> | null = null;

export default function MockGate({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    starting ??= worker.start({ onUnhandledFrame: "bypass" });
    starting.then(() => setReady(true));
  }, []);
  return ready ? children : null;
}
