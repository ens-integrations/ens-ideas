"use client";

import { useEffect, useState } from "react";
import { DateTime } from "luxon";
import { queryGraph } from "./lib/graph";

const BulkRegistrationQuery = `
  query BulkRegistrationQuery($names: [String!]!, $now: Int!) {
    registrations(
      where: { labelName_in: $names, domain_: { expiryDate_gt: $now } }
    ) {
      labelName
      registrationDate
      expiryDate
    }
  }
`;

// Registrations subgraph includes expired domains, but we can filter them out
// with the domain's `expiryDate`, which already includes the grace period
// (90 days for ENSv1 registrations, 28 days for ENSv2).
const now = Math.floor(DateTime.now().toSeconds());

const chunk = <item>(items: item[], size: number): item[][] => {
  const chunks: item[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
};

export const useBulkAvailability = (names: string[]) => {
  const [value, setValue] = useState<string[] | undefined>(undefined);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    Promise.all(
      chunk(names, 100).map(async (namesChunk) => {
        const data = await queryGraph(BulkRegistrationQuery, {
          names: namesChunk,
          now,
        });
        return data.registrations.map(
          (registration: { labelName: string }) => registration.labelName
        ) as string[];
      })
    )
      .then((results) => {
        if (cancelled) return;
        setValue(results.flat());
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { value, loading };
};
