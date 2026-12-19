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
          headerStyle: { backgroundColor: colors.surface },
          headerTintColor: colors.text,
          headerShadowVisible: false,
        }}
      />

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.text} />
        </View>
      ) : error || !event ? (
        <View style={styles.center}>
          <Ionicons name="alert-circle-outline" size={44} color={colors.danger} />
          <Text style={styles.errorText}>{error || "Event not found."}</Text>
          <Button title="Retry" onPress={loadData} />
        </View>
      ) : (
        <View style={styles.flex}>
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
            {event.image ? (
              <Image source={{ uri: event.image }} style={styles.banner} resizeMode="cover" />
            ) : null}

            <View style={styles.body}>
              <View style={styles.badgeRow}>
                <View style={styles.categoryBadge}>
                  <Text style={styles.categoryText}>{event.category}</Text>
                </View>
                <View
                  style={[
                    styles.pricePill,
                    event.price === "paid" ? styles.paidPill : styles.freePill,
                  ]}
                >
                  <Text
                    style={[
                      styles.pricePillText,
                      event.price === "paid" ? styles.paidText : styles.freeText,
                    ]}
                  >
                    {event.price === "free"
                      ? "Free"
                      : event.priceAmount != null
                      ? `₹${event.priceAmount}`
                      : "Paid"}
                  </Text>
                </View>
              </View>

              <View style={styles.titleBlock}>
                <View style={styles.accentBar} />
                <View style={styles.titleTextWrap}>
                  <Text style={styles.organizer}>{event.organizer}</Text>
                  <Text style={styles.title}>{event.title}</Text>
                </View>
              </View>

              {event.tagline ? <Text style={styles.tagline}>{event.tagline}</Text> : null}

              <View style={styles.infoCard}>
                <View style={styles.infoRow}>
                  <View style={styles.iconBox}>
                    <Ionicons name="calendar-outline" size={16} color={colors.text} />
                  </View>
                  <View style={styles.infoTextWrap}>
                    <Text style={styles.infoLabel}>Date & Time</Text>
                    <Text style={styles.infoValue}>
                      {event.date}
                      {event.time ? ` · ${event.time}` : ""}
                    </Text>
                  </View>
                </View>

                <View style={styles.infoRow}>
                  <View style={styles.iconBox}>
                    <Ionicons name="location-outline" size={16} color={colors.text} />
                  </View>
                  <View style={styles.infoTextWrap}>
                    <Text style={styles.infoLabel}>Venue</Text>
                    <Text style={styles.infoValue}>
                      {event.venue || event.location}
                      {event.city ? `, ${event.city}` : ""}
                    </Text>
                  </View>
                </View>

                {event.seats != null ? (
                  <View style={styles.infoRow}>
                    <View style={styles.iconBox}>
                      <Ionicons name="people-outline" size={16} color={colors.text} />
                    </View>
                    <View style={styles.infoTextWrap}>
                      <Text style={styles.infoLabel}>Capacity</Text>
                      <Text style={styles.infoValue}>
                        {event.seatsAvailable != null
                          ? `${event.seatsAvailable} of ${event.seats} seats available`
                          : `${event.seats} seats`}
                      </Text>
                    </View>
                  </View>
                ) : null}
              </View>

              {event.description ? (
                <View style={styles.sectionCard}>
                  <Text style={styles.sectionTitle}>About this event</Text>
                  <Text style={styles.description}>{event.description}</Text>
                </View>
              ) : null}

              {registration ? (
                <View style={styles.ticketCard}>
                  <View style={styles.ticketAccent} />
                  <View style={styles.ticketContent}>
                    <Text style={styles.ticketLabel}>YOUR REGISTRATION</Text>
                    <Text style={styles.ticketStatus}>
                      Status: {registration.status.toUpperCase()}
                    </Text>
                    <Text style={styles.ticketCode}>Ticket Code: {registration.ticketCode}</Text>
                  </View>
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
    gap: spacing.lg,
  },
  badgeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  categoryBadge: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    borderRadius: radius.full,
  },
  categoryText: {
    ...typography.label,
    color: colors.text,
  },
  pricePill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  freePill: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
  },
  paidPill: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  pricePillText: {
    fontSize: 12,
    fontWeight: "600",
  },
  freeText: {
    color: colors.text,
  },
  paidText: {
    color: colors.white,
  },
  titleBlock: {
    position: "relative",
    paddingLeft: 14,
  },
  accentBar: {
    position: "absolute",
    left: 0,
    top: 3,
    bottom: 3,
    width: 4,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
  },
  titleTextWrap: {
    gap: 3,
  },
  organizer: {
    fontSize: 11,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.6,
    color: colors.textSecondary,
  },
  title: {
    ...typography.h1,
    fontSize: 26,
    lineHeight: 32,
  },
  tagline: {
    ...typography.body,
    color: colors.textSecondary,
  },
  infoCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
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
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  infoTextWrap: {
    flex: 1,
  },
  infoLabel: {
    fontSize: 12,
    fontWeight: "500",
    color: colors.textSecondary,
  },
  infoValue: {
    fontSize: 14,
    fontWeight: "500",
    color: colors.text,
  },
  sectionCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  sectionTitle: {
    ...typography.h3,
  },
  description: {
    ...typography.body,
    color: colors.textSecondary,
  },
  ticketCard: {
    flexDirection: "row",
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  ticketAccent: {
    width: 4,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
  },
  ticketContent: {
    flex: 1,
    gap: 4,
  },
  ticketLabel: {
    ...typography.label,
    color: colors.textSecondary,
    letterSpacing: 0.6,
  },
  ticketStatus: {
    ...typography.bodyBold,
  },
  ticketCode: {
    ...typography.caption,
    color: colors.text,
  },
  footer: {
    padding: spacing.lg,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
});
