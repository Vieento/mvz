"use client";

import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, useEffect, useState } from "react";
import { fetchMe, type Tables } from "@mvz/db";
import { db } from "@/lib/db";

type Auth = { loading: boolean; signedIn: boolean; me: Tables<"staff"> | null };
const AuthContext = createContext<Auth>({ loading: true, signedIn: false, me: null });
export const useAuth = () => useContext(AuthContext);

function AuthProvider({ children }: { children: React.ReactNode }) {
  const qc = useQueryClient();
  const [userId, setUserId] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    const { data } = db().auth.onAuthStateChange((_event, session) => {
      setUserId(session?.user.id ?? null);
      if (!session) qc.clear();
    });
    return () => data.subscription.unsubscribe();
  }, [qc]);

  const me = useQuery({ queryKey: ["me", userId], queryFn: () => fetchMe(db()), enabled: !!userId });
  const loading = userId === undefined || (!!userId && me.isPending);
  return <AuthContext.Provider value={{ loading, signedIn: !!userId, me: me.data ?? null }}>{children}</AuthContext.Provider>;
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 15_000, retry: 1, refetchOnWindowFocus: true } } }));
  return (
    <QueryClientProvider client={client}>
      <AuthProvider>{children}</AuthProvider>
    </QueryClientProvider>
  );
}
