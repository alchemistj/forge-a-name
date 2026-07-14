"use client";

import type { DomainAvailabilityResult, DomainUiStatus } from "@forge/shared-types";

export type ResultRow = {
  domain: string;
  label: string;
  tld: string;
  length: number;
  uiStatus: DomainUiStatus;
  result?: DomainAvailabilityResult;
  errorMessage?: string;
};

export function toUiStatus(
  result?: DomainAvailabilityResult,
  checking = false,
): DomainUiStatus {
  if (checking) return "checking";
  if (!result) return "not_checked";
  if (result.status === "available") return "available";
  if (result.status === "unavailable") return "unavailable";
  if (result.status === "premium") return "premium";
  if (result.errorCode) return "error";
  return "unverified";
}

export function statusLabel(status: DomainUiStatus): string {
  switch (status) {
    case "not_checked":
      return "Not checked";
    case "checking":
      return "Checking";
    case "available":
      return "Available";
    case "unavailable":
      return "Unavailable";
    case "premium":
      return "Premium";
    case "unverified":
      return "Unable to verify";
    case "error":
      return "Error";
  }
}

export function formatPrice(
  value: number | null | undefined,
  currency: string | null | undefined,
): string | null {
  if (value == null || !Number.isFinite(value) || value <= 0) return null;
  const cur = currency || "USD";
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: cur,
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return `${value} ${cur}`;
  }
}
