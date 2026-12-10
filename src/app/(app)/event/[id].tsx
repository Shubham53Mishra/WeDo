import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { DateTimeField } from '@/components/DateTimeField';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Header, IconButton } from '@/components/ui/Header';
import { ColorPicker, Segmented } from '@/components/ui/Select';
import { EmptyState, ErrorBanner, LoadingView } from '@/components/ui/States';
import { Screen } from '@/components/ui/Screen';
import { TextField } from '@/components/ui/TextField';
import { useUser } from '@/context/AuthContext';
import { useData } from '@/context/DataContext';
import { useTheme } from '@/context/ThemeContext';
import { eventsApi } from '@/services/data';
import { authErrorMessage } from '@/services/users';
import type { CalendarEvent } from '@/types';

export default function EventScreen() {
  const { id, date } = useLocalSearchParams<{ id: string; date?: string }>();
  const { events, loading } = useData();
  if (id === 'new') return <EventForm initialDate={date ? Number(date) : undefined} />;
  if (loading.events) return <LoadingView fill />;
  const event = events.find((e) => e.id === id);
  if (!event) {
    return (
      <Screen>
        <Header title="Event" back />
        <EmptyState icon="alert-circle" title="Event not found" message="It may have been deleted." />
      </Screen>
    );
  }
  return <EventForm event={event} />;
}

const DURATIONS = [
  { key: '30', label: '30 mins' },
  { key: '60', label: '1 hour' },
  { key: '90', label: '1.5 hours' },
  { key: '120', label: '2 hours' },
];
const PLACES = ['Zoom', 'Office', 'Google Meet', 'Home'];

function EventForm({ event, initialDate }: { event?: CalendarEvent; initialDate?: number }) {
  const { colors } = useTheme();
  const { uid } = useUser();
  const initialStart = (() => {
    if (event) return event.startAt;
    const d = initialDate ? new Date(initialDate) : new Date();
    const now = new Date();
    d.setHours(Math.min(now.getHours() + 1, 23), 0, 0, 0);
    return d.getTime();
  })();
  const [title, setTitle] = useState(event?.title ?? '');
  const [start, setStart] = useState(initialStart);
  const [duration, setDuration] = useState(String(event?.durationMins ?? 60));
  const [location, setLocation] = useState(event?.location ?? 'Zoom');
  const [color, setColor] = useState(event?.color ?? 'primary');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const merge = (ms: number, part: 'date' | 'time') => {
    const d = new Date(start);
    const n = new Date(ms);
    if (part === 'date') d.setFullYear(n.getFullYear(), n.getMonth(), n.getDate());
    else d.setHours(n.getHours(), n.getMinutes(), 0, 0);
    setStart(d.getTime());
  };

  const submit = async () => {
    if (!title.trim()) return setError('Please enter an event title.');
    setSaving(true);
    setError(null);
    const data = { title, startAt: start, durationMins: Number(duration), location: location.trim(), color };
    try {
      if (event) await eventsApi.update(uid, event.id, { ...data, title: title.trim() });
      else await eventsApi.create(uid, data);
      router.back();
    } catch (e) {
      setError(authErrorMessage(e));
      setSaving(false);
    }
  };

  const remove = () =>
    Alert.alert('Delete event', `Delete "${event?.title}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await eventsApi.remove(uid, event!.id);
            router.back();
          } catch (e) {
            setError(authErrorMessage(e));
          }
        },
      },
    ]);

  return (
    <Screen>
      <Header
        title={event ? 'Edit Event' : 'Add Event'}
        back
        right={event ? <IconButton icon="trash-2" label="Delete event" color={colors.danger} onPress={remove} /> : undefined}
      />
      <ErrorBanner message={error} />
      <TextField label="Title" placeholder="e.g. Design Review" value={title} onChangeText={setTitle} icon="edit-3" />
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <DateTimeField label="Date" mode="date" value={start} onChange={(v) => merge(v, 'date')} />
        <DateTimeField label="Start time" mode="time" value={start} onChange={(v) => merge(v, 'time')} />
      </View>
      <Segmented label="Duration" value={duration} onChange={setDuration} options={DURATIONS} />
      <Segmented
        label="Where"
        value={PLACES.includes(location) ? location : ''}
        onChange={setLocation}
        options={PLACES.map((p) => ({ key: p, label: p }))}
      />
      <TextField placeholder="Or type a location" value={location} onChangeText={setLocation} icon="map-pin" />
      <AppText size={13} weight="medium" tone="secondary" style={{ marginBottom: 10 }}>
        Colour
      </AppText>
      <ColorPicker value={color} onChange={setColor} />
      <Button title={event ? 'Save Changes' : 'Add Event'} icon={event ? undefined : 'plus'} onPress={submit} loading={saving} style={{ marginTop: 28 }} />
    </Screen>
  );
}
