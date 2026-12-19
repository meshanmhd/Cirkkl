import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { getEvents } from "@/src/api/events";
import { EventSummary } from "@/src/types";
import { Screen } from "@/src/components/Screen";
import { EventCard } from "@/src/components/EventCard";
import { Button } from "@/src/components/Button";
import { colors, radius, spacing, typography } from "@/src/theme";

type TimeFilter = "upcoming" | "all" | "past";

const FILTERS: { label: string; value: TimeFilter }[] = [
  { label: "Upcoming", value: "upcoming" },
  { label: "All", value: "all" },
  { label: "Past", value: "past" },
];

export default function EventsScreen() {
  const router = useRouter();
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [search, setSearch] = useState("");
  const [timeFilter, setTimeFilter] = useState<TimeFilter>("upcoming");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadEvents = useCallback(
    async (query?: string, filter: TimeFilter = timeFilter, isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const res = await getEvents({
          search: query?.trim() || undefined,
          timeFilter: filter,
          limit: 25,
        });
        setEvents(res.items);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load events.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [timeFilter]
  );

  useEffect(() => {
    loadEvents(search, timeFilter);
  }, [timeFilter]);

  const handleSearchSubmit = () => {
    loadEvents(search, timeFilter);
  };

  return (
    <Screen>
      <View style={styles.controls}>
        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={18} color={colors.textMuted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            onSubmitEditing={handleSearchSubmit}
            placeholder="Search campus events..."
            placeholderTextColor={colors.textMuted}
            returnKeyType="search"
            style={styles.searchInput}
          />
          {search.length > 0 ? (
            <Ionicons
              name="close-circle"
              size={18}
              color={colors.textMuted}
              onPress={() => {
                setSearch("");
                loadEvents("", timeFilter);
              }}
            />
          ) : null}
        </View>

        <View style={styles.filterRow}>
          {FILTERS.map((f) => {
            const active = f.value === timeFilter;
            return (
              <Pressable
                key={f.value}
                onPress={() => setTimeFilter(f.value)}
                style={[styles.pill, active && styles.pillActive]}
              >
                <Text style={[styles.pillText, active && styles.pillTextActive]}>
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.text} />
          <Text style={styles.statusText}>Loading events...</Text>
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Ionicons name="cloud-offline-outline" size={44} color={colors.danger} />
          <Text style={styles.errorTitle}>Could not load events</Text>
          <Text style={styles.statusText}>{error}</Text>
          <Button
            title="Try Again"
            onPress={() => loadEvents(search, timeFilter)}
            style={styles.retryBtn}
          />
        </View>
      ) : (
        <FlatList
          showsVerticalScrollIndicator={false}
          data={events}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadEvents(search, timeFilter, true)}
              tintColor={colors.text}
            />
          }
          renderItem={({ item }) => (
            <EventCard
              event={item}
              onPress={() => router.push(`/event/${item.id}`)}
            />
          )}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Ionicons name="calendar-clear-outline" size={44} color={colors.textMuted} />
              <Text style={styles.emptyTitle}>No events found</Text>
              <Text style={styles.statusText}>
                {search ? "Try a different search term." : "Check back soon for upcoming events."}
              </Text>
            </View>
          }
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  controls: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing.md,
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    height: 44,
    gap: spacing.sm,
  },
  searchInput: {
    flex: 1,
    ...typography.body,
    paddingVertical: 0,
  },
  filterRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  pill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  pillActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  pillText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: colors.textSecondary,
  },
  pillTextActive: {
    color: colors.text,
  },
  listContent: {
    padding: spacing.lg,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xxl,
    gap: spacing.sm,
  },
  empty: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: spacing.xxxl * 2,
    gap: spacing.sm,
  },
  errorTitle: {
    ...typography.h3,
    marginTop: spacing.sm,
  },
  emptyTitle: {
    ...typography.h3,
    marginTop: spacing.sm,
  },
  statusText: {
    ...typography.caption,
    textAlign: "center",
  },
  retryBtn: {
    marginTop: spacing.md,
    minWidth: 140,
  },
});
