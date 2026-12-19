import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { getProfile, updateProfile } from "@/src/api/auth";
import { useAuth } from "@/src/context/AuthContext";
import { UserProfile } from "@/src/types";
import { Screen } from "@/src/components/Screen";
import { Button } from "@/src/components/Button";
import { colors, radius, spacing, typography } from "@/src/theme";

export default function ProfileScreen() {
  const { user, signOut } = useAuth();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [fullName, setFullName] = useState("");
  const [college, setCollege] = useState("");
  const [branch, setBranch] = useState("");
  const [bio, setBio] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getProfile();
      setProfile(res.profile);
      setFullName(res.profile.fullName || "");
      setCollege(res.profile.college || "");
      setBranch(res.profile.branch || "");
      setBio(res.profile.bio || "");
    } catch {
      setFullName(user?.user?.name || "");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await updateProfile({
        fullName: fullName.trim() || undefined,
        college: college.trim() || undefined,
        branch: branch.trim() || undefined,
        bio: bio.trim() || undefined,
      });
      setProfile(res.profile);
      Alert.alert("Saved", "Your profile has been updated.");
    } catch (err) {
      Alert.alert("Update Failed", err instanceof Error ? err.message : "Could not save profile.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <Screen>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.text} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.container}>
        <View style={styles.card}>
          <View style={styles.accentBar} />
          <View style={styles.cardContent}>
            <Text style={styles.name}>
              {profile?.fullName || user?.user?.name || "Cirkkl Member"}
            </Text>
            <Text style={styles.email}>{profile?.email || user?.email || ""}</Text>
            {profile?.cklId ? (
              <View style={styles.cklBadge}>
                <Text style={styles.cklId}>CKL ID: {profile.cklId}</Text>
              </View>
            ) : null}
          </View>
        </View>

        <View style={styles.formCard}>
          <View style={styles.field}>
            <Text style={styles.label}>Full Name</Text>
            <TextInput
              value={fullName}
              onChangeText={setFullName}
              placeholder="Your full name"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>College</Text>
            <TextInput
              value={college}
              onChangeText={setCollege}
              placeholder="Your college or university"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Branch / Department</Text>
            <TextInput
              value={branch}
              onChangeText={setBranch}
              placeholder="e.g. Computer Science"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Bio</Text>
            <TextInput
              value={bio}
              onChangeText={setBio}
              placeholder="Short bio (max 160 chars)"
              placeholderTextColor={colors.textMuted}
              maxLength={160}
              multiline
              style={[styles.input, styles.textArea]}
            />
          </View>

          <Button title="Save Profile" onPress={handleSave} loading={saving} />
        </View>

        <Button title="Sign Out" onPress={signOut} variant="outline" style={styles.signOutBtn} />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  container: {
    padding: spacing.lg,
    gap: spacing.lg,
  },
  card: {
    flexDirection: "row",
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  accentBar: {
    width: 4,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
  },
  cardContent: {
    flex: 1,
    gap: 4,
  },
  name: {
    ...typography.h2,
  },
  email: {
    ...typography.caption,
  },
  cklBadge: {
    alignSelf: "flex-start",
    backgroundColor: colors.accentSoft,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.full,
    marginTop: spacing.xs,
  },
  cklId: {
    ...typography.label,
    color: colors.text,
  },
  formCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  field: {
    gap: spacing.xs,
  },
  label: {
    ...typography.label,
  },
  input: {
    height: 46,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    ...typography.body,
  },
  textArea: {
    height: 88,
    paddingTop: spacing.md,
    textAlignVertical: "top",
  },
  signOutBtn: {
    marginTop: spacing.xs,
  },
});
