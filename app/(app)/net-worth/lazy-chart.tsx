"use client";

import dynamic from "next/dynamic";

/** Recharts is large, so it is fetched only when this page is open. */
export const LazyChart = dynamic(() => import("./chart"), { ssr: false, loading: () => <div className="h-56" /> });
