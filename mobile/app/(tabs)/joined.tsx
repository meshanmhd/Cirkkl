import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Screen } from "@/src/components/Screen";
import { spacing, typography } from "@/src/theme";

export default function JoinedScreen() {
  return (
    <Screen>
      <View style={styles.container}>
        <Text style={styles.text}>Your joined events will appear here.</Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: spacing.lg, justifyContent: "center", alignItems: "center" },
  text: { ...typography.body },
});
