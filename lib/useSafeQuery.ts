"use client";

import { useEffect, useState } from "react";
import { useConvex } from "convex/react";
import { getFunctionName } from "convex/server";
import type {
  FunctionArgs,
  FunctionReference,
  FunctionReturnType,
} from "convex/server";

/**
 * Subscribe to a Convex query without throwing into React.
 * Missing production functions and other server errors become `unavailable`
 * so optional COP features cannot take down the dashboard.
 */
export function useSafeQuery<Query extends FunctionReference<"query">>(
  query: Query,
  args: FunctionArgs<Query> | "skip",
  fallback: FunctionReturnType<Query>,
): {
  data: FunctionReturnType<Query> | undefined;
  unavailable: boolean;
} {
  const convex = useConvex();
  const [state, setState] = useState<{
    data: FunctionReturnType<Query> | undefined;
    unavailable: boolean;
  }>({ data: undefined, unavailable: false });

  const queryKey = getFunctionName(query);
  const argsKey = args === "skip" ? "skip" : JSON.stringify(args);

  useEffect(() => {
    if (args === "skip") {
      setState({ data: undefined, unavailable: false });
      return;
    }
    const watch = convex.watchQuery(query, args as FunctionArgs<Query>);
    const read = () => {
      try {
        const value = watch.localQueryResult();
        setState((prev) =>
          prev.data === value && !prev.unavailable
            ? prev
            : { data: value, unavailable: false },
        );
      } catch {
        setState((prev) =>
          prev.unavailable && prev.data === fallback
            ? prev
            : { data: fallback, unavailable: true },
        );
      }
    };
    read();
    return watch.onUpdate(read);
    // `query` is a Convex anyApi proxy; identity changes every render.
    // fallback is a stable empty default from the caller.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [convex, queryKey, argsKey]);

  return state;
}
