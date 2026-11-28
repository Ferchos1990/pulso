"use client";

import { useSearchParams } from "next/navigation";

export function SentTo() {
  const email = useSearchParams().get("email");
  if (!email) return null;
  return (
    <>
      {" "}
      a <strong className="break-all">{email}</strong>
    </>
  );
}
