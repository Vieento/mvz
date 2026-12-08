import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { db } from "@/lib/db";
import { Providers, useSession } from "@/lib/session";
import { LoginScreen } from "@/ui/login";
import { Btn, Loading, Txt, colors, spacing } from "@/ui/kit";

function Gate() {
  const { loading, signedIn, me } = useSession();
  if (loading) return <Loading />;
  if (!signedIn) return <LoginScreen />;
  if (!me) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.lg, padding: spacing.xxl }}>
        <Txt size="xl" bold>Esta cuenta no está dada de alta</Txt>
        <Txt muted style={{ textAlign: "center", maxWidth: 520 }}>Pide a administración que agregue la cuenta de la tablet en Personal, con rol “Tablet compartida”.</Txt>
        <Btn label="Cerrar sesión" variant="secondary" onPress={() => db().auth.signOut()} />
      </View>
    );
  }
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, animation: "fade" }} />;
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
        <StatusBar style="dark" />
        <Providers>
          <Gate />
        </Providers>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
