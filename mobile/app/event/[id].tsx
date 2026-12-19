import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { getEvent, getMyRegistration, joinEvent } from "@/src/api/events";
import { ApiError } from "@/src/api/client";
import { EventDetail, MyRegistration } from "@/src/types";
import { Screen } from "@/src/components/Screen";
import { Button } from "@/src/components/Button";
import { colors, radius, spacing, typography } from "@/src/theme";

export default function EventDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [event, setEvent] = useState<EventDetail | null>(null);
  const [registration, setRegistration] = useState<MyRegistration | null>(null);
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);

    try {
      const detail = await getEvent(id);
      setEvent(detail);
      try {
        const regRes = await getMyRegistration(detail.id);
        setRegistration(regRes.registration);
      } catch {
        setRegistration(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load event details.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleJoin = async () => {
    if (!event) return;
    if (event.price === "paid") {
      Alert.alert(
        "Paid Event",
        "This event requires ticket/payment selection. Please complete registration on the web app."
      );
      return;
    }

    setJoining(true);
    try {
      const res = await joinEvent(event.id);
      setRegistration({
        id: res.registrationId,
        status: res.status,
        attended: false,
        ticketCode: res.ticketCode,
      });
      Alert.alert("Registered!", `Your ticket code is ${res.ticketCode}`);
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : "Could not register for this event. Please try again.";
      Alert.alert("Registration Failed", message);
    } finally {
      setJoining(false);
    }
  };

  return (
    <Screen edges={["left", "right", "bottom"]}>
      <Stack.Screen
        options={{
          title: event?.title ? event.title : "Event Details",
          headerBackTitle: "Back",
        }}
      />

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : error || !event ? (
        <View style={styles.center}>
          <Ionicons name="alert-circle-outline" size={44} color={colors.danger} />
          <Text style={styles.errorText}>{error || "Event not found."}</Text>
          <Button title="Retry" onPress={loadData} />
        </View>
      ) : (
        <View style={styles.flex}>
          <ScrollView contentContainerStyle={styles.scrollContent}>
            {event.image ? (
              <Image source={{ uri: event.image }} style={styles.banner} resizeMode="cover" />
            ) : null}

            <View style={styles.body}>
              <View style={styles.badgeRow}>
                <View style={styles.categoryBadge}>
                  <Text style={styles.categoryText}>{event.category}</Text>
                </View>
                <Text style={styles.priceLabel}>
                  {event.price === "free"
                    ? "Free"
                    : event.priceAmount != null
                    ? `₹${event.priceAmount}`
                    : "Paid"}
                </Text>
              </View>

              <Text style={styles.title}>{event.title}</Text>
              {event.tagline ? <Text style={styles.tagline}>{event.tagline}</Text> : null}

              <View style={styles.infoCard}>
                <View style={styles.infoRow}>
                  <Ionicons name="calendar-outline" size={18} color={colors.primary} />
                  <Text style={styles.infoText}>
                    {event.date}
                    {event.time ? ` · ${event.time}` : ""}
                  </Text>
                </View>
                <View style={styles.infoRow}>
                  <Ionicons name="location-outline" size={18} color={colors.primary} />
                  <Text style={styles.infoText}>
                    {event.venue || event.location}
                    {event.city ? `, ${event.city}` : ""}
                  </Text>
                </View>
                <View style={styles.infoRow}>
                  <Ionicons name="business-outline" size={18} color={colors.primary} />
                  <Text style={styles.infoText}>Hosted by {event.organizer}</Text>
                </View>
                {event.seats != null ? (
                  <View style={styles.infoRow}>
                    <Ionicons name="people-outline" size={18} color={colors.primary} />
                    <Text style={styles.infoText}>
                      {event.seatsAvailable != null
                        ? `${event.seatsAvailable} of ${event.seats} seats available`
                        : `${event.seats} seats`}
                    </Text>
                  </View>
                ) : null}
              </View>

              {event.description ? (
                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>About</Text>
                  <Text style={styles.description}>{event.description}</Text>
                </View>
              ) : null}

              {registration ? (
                <View style={styles.ticketCard}>
                  <Text style={styles.ticketLabel}>YOUR REGISTRATION</Text>
                  <Text style={styles.ticketStatus}>
                    Status: {registration.status.toUpperCase()}
                  </Text>
                  <Text style={styles.ticketCode}>Ticket: {registration.ticketCode}</Text>
                </View>
              ) : null}
            </View>
          </ScrollView>

          {!registration ? (
            <View style={styles.footer}>
              <Button
                title={event.isFull ? "Event Full" : "Join Event"}
                onPress={handleJoin}
                loading={joining}
                disabled={event.isFull || event.status !== "published"}
              />
            </View>
          ) : null}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xxl,
    gap: spacing.md,
  },
  errorText: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: "center",
  },
  scrollContent: {
    paddingBottom: spacing.xxxl,
  },
  banner: {
    width: "100%",
    height: 220,
    backgroundColor: colors.surfaceMuted,
  },
  body: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  badgeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  categoryBadge: {
    backgroundColor: colors.primaryLight,
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
    borderRadius: radius.full,
  },
  categoryText: {
    ...typography.label,
    color: colors.primary,
  },
  priceLabel: {
    ...typography.bodyBold,
    color: colors.primary,
  },
  title: {
    ...typography.h1,
  },
  tagline: {
    ...typography.body,
    color: colors.textSecondary,
  },
  infoCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  infoText: {
    ...typography.body,
    flex: 1,
  },
  section: {
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  sectionTitle: {
    ...typography.h3,
  },
  description: {
    ...typography.body,
    color: colors.textSecondary,
  },
  ticketCard: {
    backgroundColor: colors.successLight,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: 4,
  },
  ticketLabel: {
    ...typography.label,
    color: colors.success,
  },
  ticketStatus: {
    ...typography.bodyBold,
  },
  ticketCode: {
    ...typography.caption,
  },
  footer: {
    padding: spacing.lg,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
});
