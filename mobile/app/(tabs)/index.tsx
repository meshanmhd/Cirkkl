import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { getEvents } from "@/src/api/events";
import { EventSummary } from "@/src/types";
import { Screen } from "@/src/components/Screen";
import { Button } from "@/src/components/Button";
import { EventCard } from "@/src/components/EventCard";
import { colors, radius, spacing, typography } from "@/src/theme";

export default function HomeScreen() {
  const router = useRouter();
  const [upcoming, setUpcoming] = useState<EventSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadUpcoming = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const res = await getEvents({ timeFilter: "upcoming", limit: 3 });
      setUpcoming(res.items);
    } catch {
      // Non-blocking on home screen
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadUpcoming();
  }, [loadUpcoming]);

  return (
    <Screen>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadUpcoming(true)}
            tintColor={colors.text}
          />
        }
      >
        {/* Hero Card matching web HeroSection */}
        <View style={styles.heroCard}>
          <View style={styles.heroBadge}>
            <View style={styles.heroDot} />
            <Text style={styles.heroBadgeText}>CAMPUS CIRCLE</Text>
          </View>

          <Text style={styles.heroTitle}>
            What&apos;s{"\n"}
            <Text style={styles.heroAccent}>Happening</Text>
            {"\n"}on Campus?
          </Text>

          <Text style={styles.heroSubtitle}>
            Discover everything happening on campus — events, workshops, hackathons, clubs and more,
            all brought together in one circle.
          </Text>

          <View style={styles.heroActions}>
            <Button
              title="Explore Events"
              onPress={() => router.push("/(tabs)/events")}
              style={styles.heroBtn}
            />
            <Button
              title="My Tickets"
              variant="outline"
              onPress={() => router.push("/(tabs)/joined")}
              style={styles.heroBtn}
            />
          </View>
        </View>

        {/* Upcoming Events Preview */}
        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleRow}>
            <View style={styles.sectionAccent} />
            <Text style={styles.sectionTitle}>Upcoming Events</Text>
          </View>
          <Pressable
            onPress={() => router.push("/(tabs)/events")}
            style={styles.seeAllBtn}
          >
            <Text style={styles.seeAllText}>See all</Text>
            <Ionicons name="arrow-forward" size={14} color={colors.text} />
          </Pressable>
        </View>

        {loading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="small" color={colors.text} />
          </View>
        ) : upcoming.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>No upcoming events right now.</Text>
          </View>
        ) : (
          upcoming.map((event) => (
            <EventCard
              key={event.id}
              event={event}
              onPress={() => router.push(`/event/${event.id}`)}
            />
          ))
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: spacing.lg,
    paddingBottom: spacing.xxxl,
  },
  heroCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.xxl,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.md,
    marginBottom: spacing.xxl,
  },
  heroBadge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 6,
    backgroundColor: colors.surfaceMuted,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
  },
  heroDot: {
    width: 7,
    height: 7,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
  },
  heroBadgeText: {
    fontSize: 10.5,
    fontWeight: "700",
    letterSpacing: 0.8,
    color: colors.textSecondary,
  },
  heroTitle: {
    fontSize: 34,
    fontWeight: "800",
    lineHeight: 38,
    letterSpacing: -0.8,
    color: colors.text,
  },
  heroAccent: {
    color: colors.accent,
  },
  heroSubtitle: {
    ...typography.body,
    color: colors.textSecondary,
    lineHeight: 22,
  },
  heroActions: {
    flexDirection: "row",
    gap: spacing.md,
    marginTop: spacing.sm,
  },
  heroBtn: {
    flex: 1,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.lg,
  },
  sectionTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  sectionAccent: {
    width: 4,
    height: 18,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
  },
  sectionTitle: {
    ...typography.h2,
    fontSize: 20,
  },
  seeAllBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  seeAllText: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.text,
  },
  loadingWrap: {
    paddingVertical: spacing.xxl,
    alignItems: "center",
  },
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xl,
    alignItems: "center",
  },
  emptyText: {
    ...typography.caption,
  },
});
