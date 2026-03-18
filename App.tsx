import React, { useState, useEffect, useCallback } from "react";
import {
  SafeAreaView,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Alert,
  Platform,
  Modal,
  FlatList,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

/* ===================== TYPES ===================== */

type TimeSlot = {
  id: string;
  courseName: string;
  startTime: string; // "HH:MM"
  endTime: string;   // "HH:MM"
  day: string;
  completed: boolean;
  createdAt: number;
};

type Member = {
  id: string;
  name: string;
  email: string;
  joinedAt: number;
};

type Timetable = {
  id: string;
  title: string;
  slots: TimeSlot[];
  members: Member[];
  createdAt: number;
  updatedAt: number;
};

/* ===================== CONSTANTS ===================== */

const STORAGE_KEYS = {
  TIMETABLES: "jamb_study_timetables",
  ACTIVE_TIMETABLE: "jamb_study_active_timetable",
};

const DAYS_OF_WEEK = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

const HOUR_OPTIONS: string[] = [];
(() => {
  for (let h = 6; h <= 23; h++) {
    for (const m of ["00", "30"]) {
      const label = `${h.toString().padStart(2, "0")}:${m}`;
      HOUR_OPTIONS.push(label);
    }
  }
})();

const COLORS = {
  primary: "#1E3A5F",
  primaryLight: "#2E5984",
  accent: "#F59E0B",
  accentLight: "#FCD34D",
  success: "#10B981",
  successLight: "#D1FAE5",
  danger: "#EF4444",
  dangerLight: "#FEE2E2",
  bg: "#F0F4F8",
  card: "#FFFFFF",
  text: "#1E293B",
  textMuted: "#64748B",
  border: "#CBD5E1",
  inputBg: "#F8FAFC",
  memberColors: ["#667EEA", "#764BA2", "#F59E0B", "#10B981", "#EF4444", "#3B82F6", "#EC4899", "#8B5CF6"],
};

/* ===================== HELPERS ===================== */

function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
}

function timeToMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

function formatTime12(time: string): string {
  const [h, m] = time.split(":").map(Number);
  const ampm = h >= 12 ? "PM" : "AM";
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${m.toString().padStart(2, "0")} ${ampm}`;
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good Morning";
  if (hour < 17) return "Good Afternoon";
  return "Good Evening";
}

function getMemberAvatar(name: string, index: number): { letter: string; color: string } {
  return {
    letter: name.charAt(0).toUpperCase(),
    color: COLORS.memberColors[index % COLORS.memberColors.length],
  };
}

/* ===================== ASYNC STORAGE LAYER ===================== */

async function loadTimetables(): Promise<Timetable[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.TIMETABLES);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

async function saveTimetables(timetables: Timetable[]): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEYS.TIMETABLES, JSON.stringify(timetables));
}

async function loadActiveId(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(STORAGE_KEYS.ACTIVE_TIMETABLE);
  } catch {
    return null;
  }
}

async function saveActiveId(id: string | null): Promise<void> {
  if (id) {
    await AsyncStorage.setItem(STORAGE_KEYS.ACTIVE_TIMETABLE, id);
  } else {
    await AsyncStorage.removeItem(STORAGE_KEYS.ACTIVE_TIMETABLE);
  }
}

/* ===================== SUB-COMPONENTS ===================== */

// ── Picker Modal ──
function PickerModal({
  visible,
  onClose,
  title,
  options,
  onSelect,
  selected,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  options: string[];
  onSelect: (val: string) => void;
  selected: string;
}) {
  return (
    <Modal visible={visible} transparent animationType="slide">
      <TouchableOpacity style={styles.modalOverlay} onPress={onClose} activeOpacity={1}>
        <View style={styles.modalSheet}>
          <View style={styles.modalHandle} />
          <Text style={styles.modalTitle}>{title}</Text>
          <ScrollView style={styles.modalScroll}>
            {options.map((opt) => (
              <TouchableOpacity
                key={opt}
                style={[styles.modalOption, selected === opt && styles.modalOptionActive]}
                onPress={() => {
                  onSelect(opt);
                  onClose();
                }}
              >
                <Text style={[styles.modalOptionText, selected === opt && styles.modalOptionTextActive]}>
                  {opt}
                </Text>
                {selected === opt && <Text style={styles.checkMark}>✓</Text>}
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      </TouchableOpacity>
    </Modal>
  );
}

// ── Slot Card ──
function SlotCard({
  slot,
  onToggle,
  onDelete,
}: {
  slot: TimeSlot;
  onToggle: () => void;
  onDelete: () => void;
}) {
  return (
    <View style={[styles.slotCard, slot.completed && styles.slotCardDone]}>
      <TouchableOpacity
        style={[styles.slotCheckbox, slot.completed && styles.slotCheckboxDone]}
        onPress={onToggle}
      >
        <Text style={styles.slotCheckIcon}>{slot.completed ? "✓" : ""}</Text>
      </TouchableOpacity>
      <View style={styles.slotInfo}>
        <Text style={[styles.slotCourse, slot.completed && styles.slotCourseDone]}>
          {slot.courseName}
        </Text>
        <Text style={styles.slotTime}>
          {formatTime12(slot.startTime)} – {formatTime12(slot.endTime)}
        </Text>
      </View>
      <TouchableOpacity onPress={onDelete} style={styles.slotDeleteBtn}>
        <Text style={styles.slotDeleteIcon}>🗑</Text>
      </TouchableOpacity>
    </View>
  );
}

// ── Member Chip ──
function MemberChip({
  member,
  index,
  onRemove,
}: {
  member: Member;
  index: number;
  onRemove: () => void;
}) {
  const avatar = getMemberAvatar(member.name, index);
  return (
    <View style={styles.memberChip}>
      <View style={[styles.memberAvatar, { backgroundColor: avatar.color }]}>
        <Text style={styles.memberAvatarLetter}>{avatar.letter}</Text>
      </View>
      <View style={styles.memberInfo}>
        <Text style={styles.memberName}>{member.name}</Text>
        <Text style={styles.memberEmail}>{member.email}</Text>
      </View>
      <TouchableOpacity onPress={onRemove} style={styles.memberRemoveBtn}>
        <Text style={styles.memberRemoveIcon}>✕</Text>
      </TouchableOpacity>
    </View>
  );
}

/* ===================== MAIN COMPONENT ===================== */

export default function JambStudyCard() {
  // ── State ──
  const [timetables, setTimetables] = useState<Timetable[]>([]);
  const [activeTimetable, setActiveTimetable] = useState<Timetable | null>(null);
  const [loaded, setLoaded] = useState(false);

  // Views: "home" | "detail" | "create"
  const [view, setView] = useState<"home" | "detail" | "create">("home");

  // Create timetable form
  const [newTitle, setNewTitle] = useState("");

  // Add slot form
  const [showSlotForm, setShowSlotForm] = useState(false);
  const [slotCourse, setSlotCourse] = useState("");
  const [slotDay, setSlotDay] = useState(DAYS_OF_WEEK[0]);
  const [slotStart, setSlotStart] = useState("08:00");
  const [slotEnd, setSlotEnd] = useState("09:00");

  // Picker modals
  const [showDayPicker, setShowDayPicker] = useState(false);
  const [showStartPicker, setShowStartPicker] = useState(false);
  const [showEndPicker, setShowEndPicker] = useState(false);

  // Add member form
  const [showMemberForm, setShowMemberForm] = useState(false);
  const [memberName, setMemberName] = useState("");
  const [memberEmail, setMemberEmail] = useState("");

  // ── Load from AsyncStorage on mount ──
  useEffect(() => {
    (async () => {
      const stored = await loadTimetables();
      const activeId = await loadActiveId();
      setTimetables(stored);
      if (activeId) {
        const found = stored.find((t) => t.id === activeId);
        if (found) setActiveTimetable(found);
      }
      setLoaded(true);
    })();
  }, []);

  // ── Persist whenever timetables change (after initial load) ──
  useEffect(() => {
    if (loaded) saveTimetables(timetables);
  }, [timetables, loaded]);

  useEffect(() => {
    if (loaded) saveActiveId(activeTimetable?.id ?? null);
  }, [activeTimetable, loaded]);

  // ── Sync activeTimetable reference when timetables update ──
  const syncActive = useCallback(
    (updated: Timetable[]) => {
      setTimetables(updated);
      if (activeTimetable) {
        const refreshed = updated.find((t) => t.id === activeTimetable.id);
        if (refreshed) setActiveTimetable(refreshed);
      }
    },
    [activeTimetable]
  );

  /* ===================== ACTIONS ===================== */

  const createTimetable = () => {
    if (!newTitle.trim()) {
      Alert.alert("Title Required", "Please enter a timetable name.");
      return;
    }
    const tt: Timetable = {
      id: generateId(),
      title: newTitle.trim(),
      slots: [],
      members: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const updated = [tt, ...timetables];
    setTimetables(updated);
    setActiveTimetable(tt);
    setNewTitle("");
    setView("detail");
  };

  const deleteTimetable = (id: string) => {
    Alert.alert("Delete Timetable", "Are you sure you want to delete this timetable?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          const updated = timetables.filter((t) => t.id !== id);
          setTimetables(updated);
          if (activeTimetable?.id === id) {
            setActiveTimetable(null);
            setView("home");
          }
        },
      },
    ]);
  };

  const addSlot = () => {
    if (!slotCourse.trim()) {
      Alert.alert("Course Name", "Please enter a course name.");
      return;
    }
    if (timeToMinutes(slotEnd) <= timeToMinutes(slotStart)) {
      Alert.alert("Invalid Time", "End time must be after start time.");
      return;
    }
    if (!activeTimetable) return;

    const newSlot: TimeSlot = {
      id: generateId(),
      courseName: slotCourse.trim(),
      startTime: slotStart,
      endTime: slotEnd,
      day: slotDay,
      completed: false,
      createdAt: Date.now(),
    };

    const updatedTT = {
      ...activeTimetable,
      slots: [...activeTimetable.slots, newSlot],
      updatedAt: Date.now(),
    };
    const updated = timetables.map((t) => (t.id === updatedTT.id ? updatedTT : t));
    syncActive(updated);

    setSlotCourse("");
    setSlotStart("08:00");
    setSlotEnd("09:00");
    setSlotDay(DAYS_OF_WEEK[0]);
    setShowSlotForm(false);
  };

  const toggleSlot = (slotId: string) => {
    if (!activeTimetable) return;
    const updatedTT = {
      ...activeTimetable,
      slots: activeTimetable.slots.map((s) =>
        s.id === slotId ? { ...s, completed: !s.completed } : s
      ),
      updatedAt: Date.now(),
    };
    const updated = timetables.map((t) => (t.id === updatedTT.id ? updatedTT : t));
    syncActive(updated);
  };

  const deleteSlot = (slotId: string) => {
    if (!activeTimetable) return;
    const updatedTT = {
      ...activeTimetable,
      slots: activeTimetable.slots.filter((s) => s.id !== slotId),
      updatedAt: Date.now(),
    };
    const updated = timetables.map((t) => (t.id === updatedTT.id ? updatedTT : t));
    syncActive(updated);
  };

  const addMember = () => {
    if (!memberName.trim() || !memberEmail.trim()) {
      Alert.alert("Fill All Fields", "Please enter both name and email.");
      return;
    }
    if (!activeTimetable) return;

    // duplicate email check
    if (activeTimetable.members.some((m) => m.email.toLowerCase() === memberEmail.trim().toLowerCase())) {
      Alert.alert("Already Added", "A member with this email already exists.");
      return;
    }

    const newMember: Member = {
      id: generateId(),
      name: memberName.trim(),
      email: memberEmail.trim(),
      joinedAt: Date.now(),
    };

    const updatedTT = {
      ...activeTimetable,
      members: [...activeTimetable.members, newMember],
      updatedAt: Date.now(),
    };
    const updated = timetables.map((t) => (t.id === updatedTT.id ? updatedTT : t));
    syncActive(updated);

    setMemberName("");
    setMemberEmail("");
    setShowMemberForm(false);
  };

  const removeMember = (memberId: string) => {
    if (!activeTimetable) return;
    const updatedTT = {
      ...activeTimetable,
      members: activeTimetable.members.filter((m) => m.id !== memberId),
      updatedAt: Date.now(),
    };
    const updated = timetables.map((t) => (t.id === updatedTT.id ? updatedTT : t));
    syncActive(updated);
  };

  /* ===================== COMPUTED ===================== */

  const slotsForDay = (day: string) =>
    activeTimetable?.slots
      .filter((s) => s.day === day)
      .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime)) ?? [];

  const totalSlots = activeTimetable?.slots.length ?? 0;
  const doneSlots = activeTimetable?.slots.filter((s) => s.completed).length ?? 0;
  const progressPercent = totalSlots > 0 ? (doneSlots / totalSlots) * 100 : 0;

  /* ===================== VIEWS ===================== */

  if (!loaded) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.centerBox}>
          <Text style={styles.loadingText}>Loading…</Text>
        </View>
      </SafeAreaView>
    );
  }

  // ──────────── HOME VIEW ────────────
  if (view === "home") {
    return (
      <SafeAreaView style={styles.container}>
        <ScrollView contentContainerStyle={styles.content}>
          {/* Header */}
          <View style={styles.homeHeader}>
            <Text style={styles.greeting}>{getGreeting()} 👋</Text>
            <Text style={styles.appTitle}>JambStudy Card</Text>
            <Text style={styles.appSubtitle}>Plan. Study. Conquer.</Text>
          </View>

          {/* Stats Banner */}
          <View style={styles.statsBanner}>
            <View style={styles.statItem}>
              <Text style={styles.statNumber}>{timetables.length}</Text>
              <Text style={styles.statLabel}>Timetables</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Text style={styles.statNumber}>
                {timetables.reduce((acc, t) => acc + t.slots.length, 0)}
              </Text>
              <Text style={styles.statLabel}>Total Slots</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Text style={styles.statNumber}>
                {timetables.reduce((acc, t) => acc + t.members.length, 0)}
              </Text>
              <Text style={styles.statLabel}>Members</Text>
            </View>
          </View>

          {/* Create Button */}
          <TouchableOpacity style={styles.createBtn} onPress={() => setView("create")}>
            <Text style={styles.createBtnText}>＋  Create New Timetable</Text>
          </TouchableOpacity>

          {/* Timetable List */}
          {timetables.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyIcon}>📚</Text>
              <Text style={styles.emptyText}>No timetables yet.</Text>
              <Text style={styles.emptySubText}>Tap the button above to create one!</Text>
            </View>
          ) : (
            <>
              <Text style={styles.sectionLabel}>My Timetables</Text>
              {timetables.map((tt) => {
                const done = tt.slots.filter((s) => s.completed).length;
                const pct = tt.slots.length > 0 ? (done / tt.slots.length) * 100 : 0;
                return (
                  <View key={tt.id} style={styles.ttCard}>
                    <TouchableOpacity
                      style={styles.ttCardBody}
                      onPress={() => {
                        setActiveTimetable(tt);
                        setView("detail");
                      }}
                    >
                      <View style={styles.ttCardTop}>
                        <Text style={styles.ttCardTitle}>{tt.title}</Text>
                        <Text style={styles.ttCardArrow}>›</Text>
                      </View>
                      <View style={styles.ttCardMeta}>
                        <Text style={styles.ttCardMetaText}>
                          📅 {tt.slots.length} slot{tt.slots.length !== 1 ? "s" : ""}
                        </Text>
                        <Text style={styles.ttCardMetaText}>
                          👥 {tt.members.length} member{tt.members.length !== 1 ? "s" : ""}
                        </Text>
                        <Text style={styles.ttCardMetaText}>
                          ✅ {done}/{tt.slots.length} done
                        </Text>
                      </View>
                      {/* Progress bar */}
                      <View style={styles.progressBg}>
                        <View style={[styles.progressFill, { width: `${pct}%` }]} />
                      </View>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.ttDeleteBtn}
                      onPress={() => deleteTimetable(tt.id)}
                    >
                      <Text style={styles.ttDeleteIcon}>🗑</Text>
                    </TouchableOpacity>
                  </View>
                );
              })}
            </>
          )}

          <View style={{ height: 32 }} />
        </ScrollView>
      </SafeAreaView>
    );
  }

  // ──────────── CREATE VIEW ────────────
  if (view === "create") {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.content}>
          {/* Nav */}
          <View style={styles.navBar}>
            <TouchableOpacity onPress={() => setView("home")} style={styles.navBack}>
              <Text style={styles.navBackText}>← Back</Text>
            </TouchableOpacity>
            <Text style={styles.navTitle}>New Timetable</Text>
            <View style={{ width: 60 }} />
          </View>

          <View style={styles.createForm}>
            <Text style={styles.createFormLabel}>Timetable Name</Text>
            <TextInput
              style={styles.createFormInput}
              placeholder="e.g. JAMB 2025 Study Plan"
              placeholderTextColor={COLORS.textMuted}
              value={newTitle}
              onChangeText={setNewTitle}
              autoFocus
            />
            <TouchableOpacity
              style={[styles.createSubmitBtn, !newTitle.trim() && styles.createSubmitBtnDisabled]}
              onPress={createTimetable}
              disabled={!newTitle.trim()}
            >
              <Text style={styles.createSubmitBtnText}>Create Timetable</Text>
            </TouchableOpacity>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  // ──────────── DETAIL VIEW ────────────
  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        {/* Nav */}
        <View style={styles.navBar}>
          <TouchableOpacity onPress={() => setView("home")} style={styles.navBack}>
            <Text style={styles.navBackText}>← Back</Text>
          </TouchableOpacity>
          <Text style={styles.navTitle} numberOfLines={1}>{activeTimetable?.title}</Text>
          <View style={{ width: 60 }} />
        </View>

        {/* Progress Card */}
        <View style={styles.progressCard}>
          <View style={styles.progressCardHeader}>
            <Text style={styles.progressCardTitle}>Today's Progress</Text>
            <Text style={styles.progressCardPercent}>{Math.round(progressPercent)}%</Text>
          </View>
          <View style={styles.progressBgWide}>
            <View style={[styles.progressFillWide, { width: `${progressPercent}%` }]} />
          </View>
          <Text style={styles.progressCardSub}>
            {doneSlots} of {totalSlots} slot{totalSlots !== 1 ? "s" : ""} completed
          </Text>
        </View>

        {/* Members Section */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Text style={styles.cardTitle}>👥 Members</Text>
            <TouchableOpacity onPress={() => setShowMemberForm(!showMemberForm)}>
              <Text style={styles.addBtnText}>{showMemberForm ? "Cancel" : "+ Add"}</Text>
            </TouchableOpacity>
          </View>

          {showMemberForm && (
            <View style={styles.memberFormBox}>
              <TextInput
                style={styles.memberInput}
                placeholder="Full Name"
                placeholderTextColor={COLORS.textMuted}
                value={memberName}
                onChangeText={setMemberName}
              />
              <TextInput
                style={styles.memberInput}
                placeholder="Email"
                placeholderTextColor={COLORS.textMuted}
                value={memberEmail}
                onChangeText={setMemberEmail}
                keyboardType="email-address"
                autoCapitalize="none"
              />
              <TouchableOpacity style={styles.memberSubmitBtn} onPress={addMember}>
                <Text style={styles.memberSubmitBtnText}>Add Member</Text>
              </TouchableOpacity>
            </View>
          )}

          {activeTimetable?.members.length === 0 && !showMemberForm ? (
            <Text style={styles.emptyInline}>No members yet. Tap + Add.</Text>
          ) : (
            activeTimetable?.members.map((m, i) => (
              <MemberChip key={m.id} member={m} index={i} onRemove={() => removeMember(m.id)} />
            ))
          )}
        </View>

        {/* Slots by Day */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Text style={styles.cardTitle}>📅 Schedule</Text>
            <TouchableOpacity onPress={() => setShowSlotForm(!showSlotForm)}>
              <Text style={styles.addBtnText}>{showSlotForm ? "Cancel" : "+ Add"}</Text>
            </TouchableOpacity>
          </View>

          {/* Add Slot Form */}
          {showSlotForm && (
            <View style={styles.slotFormBox}>
              <TextInput
                style={styles.slotInput}
                placeholder="Course Name (e.g. English)"
                placeholderTextColor={COLORS.textMuted}
                value={slotCourse}
                onChangeText={setSlotCourse}
              />

              {/* Day Picker */}
              <Text style={styles.slotFormLabel}>Day</Text>
              <TouchableOpacity
                style={styles.slotPickerBtn}
                onPress={() => setShowDayPicker(true)}
              >
                <Text style={styles.slotPickerBtnText}>{slotDay}</Text>
                <Text style={styles.slotPickerArrow}>▼</Text>
              </TouchableOpacity>

              {/* Start Time */}
              <Text style={styles.slotFormLabel}>Start Time</Text>
              <TouchableOpacity
                style={styles.slotPickerBtn}
                onPress={() => setShowStartPicker(true)}
              >
                <Text style={styles.slotPickerBtnText}>{formatTime12(slotStart)}</Text>
                <Text style={styles.slotPickerArrow}>▼</Text>
              </TouchableOpacity>

              {/* End Time */}
              <Text style={styles.slotFormLabel}>End Time</Text>
              <TouchableOpacity
                style={styles.slotPickerBtn}
                onPress={() => setShowEndPicker(true)}
              >
                <Text style={styles.slotPickerBtnText}>{formatTime12(slotEnd)}</Text>
                <Text style={styles.slotPickerArrow}>▼</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.slotSubmitBtn} onPress={addSlot}>
                <Text style={styles.slotSubmitBtnText}>Add to Schedule</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Render Days */}
          {totalSlots === 0 && !showSlotForm ? (
            <Text style={styles.emptyInline}>No slots yet. Tap + Add to begin.</Text>
          ) : (
            DAYS_OF_WEEK.map((day) => {
              const daySlots = slotsForDay(day);
              if (daySlots.length === 0) return null;
              return (
                <View key={day} style={styles.dayGroup}>
                  <Text style={styles.dayLabel}>{day}</Text>
                  {daySlots.map((slot) => (
                    <SlotCard
                      key={slot.id}
                      slot={slot}
                      onToggle={() => toggleSlot(slot.id)}
                      onDelete={() => deleteSlot(slot.id)}
                    />
                  ))}
                </View>
              );
            })
          )}
        </View>

        <View style={{ height: 32 }} />
      </ScrollView>

      {/* ── Picker Modals ── */}
      <PickerModal
        visible={showDayPicker}
        onClose={() => setShowDayPicker(false)}
        title="Select Day"
        options={DAYS_OF_WEEK}
        selected={slotDay}
        onSelect={setSlotDay}
      />
      <PickerModal
        visible={showStartPicker}
        onClose={() => setShowStartPicker(false)}
        title="Start Time"
        options={HOUR_OPTIONS}
        selected={slotStart}
        onSelect={setSlotStart}
      />
      <PickerModal
        visible={showEndPicker}
        onClose={() => setShowEndPicker(false)}
        title="End Time"
        options={HOUR_OPTIONS}
        selected={slotEnd}
        onSelect={setSlotEnd}
      />
    </SafeAreaView>
  );
}

/* ===================== STYLES ===================== */

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 18 },
  centerBox: { flex: 1, justifyContent: "center", alignItems: "center" },
  loadingText: { fontSize: 18, color: COLORS.textMuted, fontWeight: "600" },

  // ── Home ──
  homeHeader: {
    backgroundColor: COLORS.primary,
    borderRadius: 20,
    padding: 24,
    marginBottom: 16,
  },
  greeting: { fontSize: 15, color: COLORS.accentLight, fontWeight: "600", marginBottom: 2 },
  appTitle: { fontSize: 30, fontWeight: "800", color: "#fff", letterSpacing: -0.5 },
  appSubtitle: { fontSize: 13, color: "#93C5FD", marginTop: 4, fontWeight: "500" },

  // ── Stats Banner ──
  statsBanner: {
    flexDirection: "row",
    backgroundColor: COLORS.card,
    borderRadius: 14,
    padding: 16,
    marginBottom: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 3,
  },
  statItem: { flex: 1, alignItems: "center" },
  statNumber: { fontSize: 24, fontWeight: "800", color: COLORS.primary },
  statLabel: { fontSize: 11, color: COLORS.textMuted, fontWeight: "600", marginTop: 2 },
  statDivider: { width: 1, backgroundColor: COLORS.border, marginHorizontal: 8 },

  // ── Create Btn ──
  createBtn: {
    backgroundColor: COLORS.accent,
    borderRadius: 14,
    padding: 16,
    alignItems: "center",
    marginBottom: 20,
    shadowColor: COLORS.accent,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.35,
    shadowRadius: 6,
    elevation: 4,
  },
  createBtnText: { fontSize: 17, fontWeight: "700", color: "#1F2937" },

  // ── Section Label ──
  sectionLabel: { fontSize: 13, fontWeight: "700", color: COLORS.textMuted, marginBottom: 10, textTransform: "uppercase", letterSpacing: 0.8 },

  // ── Timetable Card ──
  ttCard: {
    backgroundColor: COLORS.card,
    borderRadius: 14,
    marginBottom: 10,
    flexDirection: "row",
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.07,
    shadowRadius: 6,
    elevation: 2,
  },
  ttCardBody: { flex: 1, padding: 16 },
  ttCardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 6 },
  ttCardTitle: { fontSize: 17, fontWeight: "700", color: COLORS.text },
  ttCardArrow: { fontSize: 22, color: COLORS.textMuted },
  ttCardMeta: { flexDirection: "row", gap: 12, flexWrap: "wrap", marginBottom: 10 },
  ttCardMetaText: { fontSize: 12, color: COLORS.textMuted, fontWeight: "500" },
  ttDeleteBtn: { padding: 16, justifyContent: "center", backgroundColor: COLORS.dangerLight },
  ttDeleteIcon: { fontSize: 18 },

  // ── Progress ──
  progressBg: { height: 6, backgroundColor: COLORS.border, borderRadius: 3, overflow: "hidden" },
  progressFill: { height: "100%", backgroundColor: COLORS.success, borderRadius: 3 },

  // ── Nav ──
  navBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 20 },
  navBack: { paddingVertical: 4 },
  navBackText: { fontSize: 16, color: COLORS.primaryLight, fontWeight: "600" },
  navTitle: { fontSize: 18, fontWeight: "700", color: COLORS.text, flex: 1, textAlign: "center" },

  // ── Create Form ──
  createForm: { marginTop: 40, alignItems: "center" },
  createFormLabel: { fontSize: 14, fontWeight: "600", color: COLORS.textMuted, marginBottom: 10, alignSelf: "flex-start" },
  createFormInput: {
    width: "100%",
    backgroundColor: COLORS.card,
    borderRadius: 12,
    padding: 16,
    fontSize: 17,
    color: COLORS.text,
    borderWidth: 2,
    borderColor: COLORS.border,
    marginBottom: 20,
  },
  createSubmitBtn: { width: "100%", backgroundColor: COLORS.primary, borderRadius: 12, padding: 16, alignItems: "center" },
  createSubmitBtnDisabled: { opacity: 0.4 },
  createSubmitBtnText: { color: "#fff", fontSize: 16, fontWeight: "700" },

  // ── Card ──
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 16,
    padding: 18,
    marginBottom: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 3,
  },
  cardHeaderRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 14 },
  cardTitle: { fontSize: 16, fontWeight: "700", color: COLORS.text },
  addBtnText: { fontSize: 14, fontWeight: "700", color: COLORS.primaryLight },

  // ── Progress Card ──
  progressCard: {
    backgroundColor: COLORS.primary,
    borderRadius: 16,
    padding: 18,
    marginBottom: 16,
  },
  progressCardHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  progressCardTitle: { fontSize: 15, fontWeight: "600", color: "#93C5FD" },
  progressCardPercent: { fontSize: 22, fontWeight: "800", color: "#fff" },
  progressBgWide: { height: 8, backgroundColor: "rgba(255,255,255,0.2)", borderRadius: 4, overflow: "hidden", marginBottom: 8 },
  progressFillWide: { height: "100%", backgroundColor: COLORS.accentLight, borderRadius: 4 },
  progressCardSub: { fontSize: 12, color: "#93C5FD", fontWeight: "500" },

  // ── Member ──
  memberChip: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  memberAvatar: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", marginRight: 12 },
  memberAvatarLetter: { fontSize: 17, fontWeight: "700", color: "#fff" },
  memberInfo: { flex: 1 },
  memberName: { fontSize: 14, fontWeight: "600", color: COLORS.text },
  memberEmail: { fontSize: 12, color: COLORS.textMuted },
  memberRemoveBtn: { padding: 6 },
  memberRemoveIcon: { fontSize: 14, color: COLORS.danger },

  memberFormBox: {
    backgroundColor: COLORS.inputBg,
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  memberInput: {
    backgroundColor: COLORS.card,
    borderRadius: 10,
    padding: 12,
    fontSize: 15,
    color: COLORS.text,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 10,
  },
  memberSubmitBtn: { backgroundColor: COLORS.primaryLight, borderRadius: 10, padding: 12, alignItems: "center" },
  memberSubmitBtnText: { color: "#fff", fontWeight: "700", fontSize: 14 },

  // ── Day Group & Slot ──
  dayGroup: { marginBottom: 12 },
  dayLabel: { fontSize: 13, fontWeight: "700", color: COLORS.primaryLight, marginBottom: 6, textTransform: "uppercase", letterSpacing: 0.6 },

  slotCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.inputBg,
    borderRadius: 10,
    padding: 10,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  slotCardDone: { backgroundColor: COLORS.successLight, borderColor: COLORS.success },
  slotCheckbox: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: COLORS.border,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
    backgroundColor: "#fff",
  },
  slotCheckboxDone: { borderColor: COLORS.success, backgroundColor: COLORS.success },
  slotCheckIcon: { fontSize: 14, color: "#fff", fontWeight: "800" },
  slotInfo: { flex: 1 },
  slotCourse: { fontSize: 15, fontWeight: "600", color: COLORS.text },
  slotCourseDone: { textDecorationLine: "line-through", color: COLORS.textMuted },
  slotTime: { fontSize: 12, color: COLORS.textMuted, marginTop: 1 },
  slotDeleteBtn: { padding: 4 },
  slotDeleteIcon: { fontSize: 16 },

  // ── Slot Form ──
  slotFormBox: {
    backgroundColor: COLORS.inputBg,
    borderRadius: 12,
    padding: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  slotInput: {
    backgroundColor: COLORS.card,
    borderRadius: 10,
    padding: 12,
    fontSize: 15,
    color: COLORS.text,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 10,
  },
  slotFormLabel: { fontSize: 12, fontWeight: "600", color: COLORS.textMuted, marginBottom: 4 },
  slotPickerBtn: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: COLORS.card,
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 10,
  },
  slotPickerBtnText: { fontSize: 15, color: COLORS.text, fontWeight: "500" },
  slotPickerArrow: { fontSize: 11, color: COLORS.textMuted },
  slotSubmitBtn: { backgroundColor: COLORS.accent, borderRadius: 10, padding: 12, alignItems: "center" },
  slotSubmitBtnText: { color: "#1F2937", fontWeight: "700", fontSize: 14 },

  // ── Empty ──
  emptyBox: { alignItems: "center", paddingVertical: 48 },
  emptyIcon: { fontSize: 48, marginBottom: 12 },
  emptyText: { fontSize: 17, fontWeight: "700", color: COLORS.text },
  emptySubText: { fontSize: 14, color: COLORS.textMuted, marginTop: 4 },
  emptyInline: { fontSize: 14, color: COLORS.textMuted, fontStyle: "italic", paddingVertical: 6 },

  // ── Picker Modal ──
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "flex-end" },
  modalSheet: { backgroundColor: "#fff", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, maxHeight: "60%" },
  modalHandle: { width: 40, height: 5, backgroundColor: COLORS.border, borderRadius: 3, alignSelf: "center", marginBottom: 16 },
  modalTitle: { fontSize: 17, fontWeight: "700", color: COLORS.text, marginBottom: 12 },
  modalScroll: { maxHeight: 260 },
  modalOption: { padding: 14, borderBottomWidth: 1, borderBottomColor: COLORS.border, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  modalOptionActive: { backgroundColor: "#EFF6FF" },
  modalOptionText: { fontSize: 15, color: COLORS.text },
  modalOptionTextActive: { color: COLORS.primaryLight, fontWeight: "600" },
  checkMark: { fontSize: 18, color: COLORS.primaryLight, fontWeight: "700" },
});