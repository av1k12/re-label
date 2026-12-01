"use client";

import { useEffect } from "react";
import { acknowledgeSales } from "@/lib/actions/alerts";

export function AcknowledgeSales() {
  useEffect(() => {
    void acknowledgeSales();
  }, []);
  return null;
}
