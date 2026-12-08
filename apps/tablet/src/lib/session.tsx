import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { ROLE_LABEL, type Role } from "@mvz/core";
import { MvzError, errorMessage, fetchMe, listStaff, type Signature, type Tables } from "@mvz/db";
import { Btn, ErrorNote, Sheet, Txt, colors, fontSize, radius, spacing } from "@/ui/kit";
import { db } from "./db";

type Staff = Tables<"staff">;

type SignOptions = {
  /** Qué se está firmando, p. ej. "Aplicar Maropitant 0.3 ml IV". */
  title: string;
  /** Roles que pueden hacerlo; si se omite, cualquiera del personal. */
  roles?: Role[];
  /** La acción; recibe la firma y debe lanzar MvzError si el servidor la rechaza. */
  run: (signature: Signature) => Promise<unknown>;
  /**
   * Si se indica y no hay conexión, la acción se guarda en memoria con esta etiqueta y se reintenta
   * sola. No se escribe en disco porque lleva el PIN: se pierde si la app se cierra.
   */
  queueLabel?: string;
};

type Session = {
  loading: boolean;
  signedIn: boolean;
  me: Staff | null;
  staff: Staff[];
  /** Última persona que firmó en esta tablet (para atribuir registros sin firma, como material). */
  lastStaffId: string | null;
  /** Pide persona + PIN y ejecuta la acción. Resuelve `true` si se hizo o quedó en cola. */
  signed: (opts: SignOptions) => Promise<boolean>;
  pendingCount: number;
};

const SessionContext = createContext<Session | null>(null);
export function useSession(): Session {
  const s = useContext(SessionContext);
  if (!s) throw new Error("useSession fuera de <Providers>");
  return s;
}

type Queued = { label: string; run: () => Promise<unknown> };
type Request = SignOptions & { resolve: (ok: boolean) => void };

function SessionProvider({ children }: { children: React.ReactNode }) {
  const qc = useQueryClient();
  const [userId, setUserId] = useState<string | null | undefined>(undefined);
  const [request, setRequest] = useState<Request | null>(null);
  const [lastStaffId, setLastStaffId] = useState<string | null>(null);
  const queue = useRef<Queued[]>([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [failures, setFailures] = useState<string[]>([]);

  useEffect(() => {
    const { data } = db().auth.onAuthStateChange((_event, session) => {
      setUserId(session?.user.id ?? null);
      if (!session) qc.clear();
    });
    return () => data.subscription.unsubscribe();
  }, [qc]);

  const me = useQuery({ queryKey: ["me", userId], queryFn: () => fetchMe(db()), enabled: !!userId });
  const staff = useQuery({ queryKey: ["staff"], queryFn: () => listStaff(db()), enabled: !!userId, staleTime: 60_000 });

  // Reintenta lo que quedó sin enviar por falta de conexión.
  useEffect(() => {
    if (!pendingCount) return;
    const id = setInterval(async () => {
      const next = queue.current[0];
      if (!next) return;
      try {
        await next.run();
        queue.current.shift();
        qc.invalidateQueries();
      } catch (e) {
        if (e instanceof MvzError && e.code === "red") return;
        queue.current.shift();
        setFailures((f) => [...f, `${next.label}: ${errorMessage(e)}`]);
      }
      setPendingCount(queue.current.length);
    }, 5_000);
    return () => clearInterval(id);
  }, [pendingCount, qc]);

  const signed = useCallback((opts: SignOptions) => new Promise<boolean>((resolve) => setRequest({ ...opts, resolve })), []);

  const finish = (ok: boolean) => {
    request?.resolve(ok);
    setRequest(null);
  };

  const enqueue = (q: Queued) => {
    queue.current.push(q);
    setPendingCount(queue.current.length);
  };

  const loading = userId === undefined || (!!userId && me.isPending);
  return (
    <SessionContext.Provider value={{ loading, signedIn: !!userId, me: me.data ?? null, staff: staff.data ?? [], lastStaffId, signed, pendingCount }}>
      {pendingCount > 0 ? (
        <View accessibilityRole="alert" style={{ backgroundColor: colors.warning, paddingVertical: 8, paddingHorizontal: spacing.lg }}>
          <Text style={{ color: "#fff", fontSize: fontSize.md, fontWeight: "700" }}>
            Sin conexión · {pendingCount} {pendingCount === 1 ? "registro pendiente" : "registros pendientes"} de enviar. No cierres la app; se envían solos al volver el WiFi.
          </Text>
        </View>
      ) : null}
      {failures.map((f, i) => (
        <Pressable key={i} accessibilityRole="alert" onPress={() => setFailures((x) => x.filter((_, j) => j !== i))} style={{ backgroundColor: colors.danger, paddingVertical: 8, paddingHorizontal: spacing.lg }}>
          <Text style={{ color: "#fff", fontSize: fontSize.md, fontWeight: "700" }}>No se pudo registrar · {f} · Toca para descartar y vuelve a registrarlo.</Text>
        </Pressable>
      ))}
      {children}
      {request ? (
        <PinDialog
          request={request}
          staff={staff.data ?? []}
          initialStaffId={lastStaffId}
          onSigned={setLastStaffId}
          onQueue={enqueue}
          onDone={() => {
            qc.invalidateQueries();
            finish(true);
          }}
          onCancel={() => finish(false)}
        />
      ) : null}
    </SessionContext.Provider>
  );
}

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "⌫"];

function PinDialog({ request, staff, initialStaffId, onSigned, onQueue, onDone, onCancel }: {
  request: Request; staff: Staff[]; initialStaffId: string | null;
  onSigned: (id: string) => void; onQueue: (q: Queued) => void; onDone: () => void; onCancel: () => void;
}) {
  const eligible = staff.filter((s) => s.role !== "dispositivo" && (!request.roles || request.roles.includes(s.role as Role)));
  const [who, setWho] = useState<string | null>(eligible.some((s) => s.id === initialStaffId) ? initialStaffId : null);
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const person = eligible.find((s) => s.id === who);

  async function submit(full: string) {
    if (!who) return;
    const signature = { staffId: who, pin: full };
    setBusy(true);
    setError(null);
    try {
      await request.run(signature);
      onSigned(who);
      onDone();
    } catch (e) {
      if (e instanceof MvzError && e.code === "red" && request.queueLabel) {
        onQueue({ label: request.queueLabel, run: () => request.run(signature) });
        onSigned(who);
        onDone();
        return;
      }
      setError(errorMessage(e));
      setPin("");
    } finally {
      setBusy(false);
    }
  }

  function press(k: string) {
    if (busy || !k) return;
    if (k === "⌫") return setPin(pin.slice(0, -1));
    const next = (pin + k).slice(0, 4);
    setPin(next);
    if (next.length === 4) submit(next);
  }

  return (
    <Sheet open onClose={onCancel} title={request.title} width={person ? 420 : 720}>
      {!person ? (
        <>
          <Txt muted>
            ¿Quién lo registra?{request.roles ? ` Solo ${request.roles.map((r) => ROLE_LABEL[r]).join(" o ")}.` : ""}
          </Txt>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.md }}>
            {eligible.map((s) => (
              <Pressable
                key={s.id}
                accessibilityRole="button"
                accessibilityLabel={s.full_name}
                onPress={() => setWho(s.id)}
                style={{ width: 200, minHeight: 72, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, padding: spacing.md, justifyContent: "center" }}
              >
                <Txt bold numberOfLines={1}>{s.full_name}</Txt>
                <Txt size="sm" muted>{ROLE_LABEL[s.role as Role]}{s.has_pin ? "" : " · sin PIN"}</Txt>
              </Pressable>
            ))}
          </View>
          {!eligible.length ? <ErrorNote>No hay personal con ese rol. Agrégalo en el backoffice.</ErrorNote> : null}
        </>
      ) : (
        <View style={{ alignItems: "center", gap: spacing.lg }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Cambiar de persona" onPress={() => { setWho(null); setPin(""); setError(null); }}>
            <Txt size="lg" bold style={{ textAlign: "center" }}>{person.full_name}</Txt>
            <Txt size="sm" color={colors.brandDark} style={{ textAlign: "center" }}>Cambiar de persona</Txt>
          </Pressable>
          <View accessibilityLabel={`PIN: ${pin.length} de 4 dígitos`} style={{ flexDirection: "row", gap: spacing.md }}>
            {[0, 1, 2, 3].map((i) => (
              <View key={i} style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.brand, backgroundColor: i < pin.length ? colors.brand : "transparent" }} />
            ))}
          </View>
          <ErrorNote>{error}</ErrorNote>
          <View style={{ flexDirection: "row", flexWrap: "wrap", width: 300, gap: 12, justifyContent: "center" }}>
            {KEYS.map((k, i) => (
              <Pressable
                key={i}
                disabled={!k || busy}
                accessibilityRole={k ? "button" : undefined}
                accessibilityLabel={k === "⌫" ? "Borrar" : k ? `Dígito ${k}` : undefined}
                onPress={() => press(k)}
                style={({ pressed }) => ({ width: 88, height: 68, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: !k ? "transparent" : pressed ? colors.brandSoft : colors.surfaceAlt, opacity: busy ? 0.5 : 1 })}
              >
                <Text style={{ fontSize: 28, fontWeight: "700", color: colors.text }}>{k}</Text>
              </Pressable>
            ))}
          </View>
          <Btn label="Cancelar" variant="ghost" onPress={onCancel} />
        </View>
      )}
    </Sheet>
  );
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 15_000, retry: 1 } } }));
  return (
    <QueryClientProvider client={client}>
      <SessionProvider>{children}</SessionProvider>
    </QueryClientProvider>
  );
}
