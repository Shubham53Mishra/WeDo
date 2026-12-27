// Stand-ins for expo-notifications, AsyncStorage, react-native and src/services/push.ts, for alarm-service.mjs.
export const state = { scheduled: new Map(), shown: [], storage: new Map(), granted: true, asked: 0, told: [], push: async () => {} };
// expo-notifications
export const AndroidImportance = { HIGH: 4, DEFAULT: 3 };
export const SchedulableTriggerInputTypes = { DATE: 'date', DAILY: 'daily' };
export const setNotificationChannelAsync = async () => {};
export const getPermissionsAsync = async () => ({ granted: state.granted, canAskAgain: true });
export const requestPermissionsAsync = async () => { state.asked++; return { granted: state.granted }; };
export const getAllScheduledNotificationsAsync = async () => [...state.scheduled.values()];
export const cancelScheduledNotificationAsync = async (id) => { state.scheduled.delete(id); };
export const scheduleNotificationAsync = async (n) => {
  if (n.trigger.type) state.scheduled.set(n.identifier, n); else state.shown.push(n);
  return n.identifier;
};
// react-native
export const Platform = { OS: 'android' };
// src/services/push.ts
export const pushAvailable = () => true;
export const syncPush = (w) => { state.told.push({ ...w, alarms: state.scheduled.size }); return state.push(w); };
// AsyncStorage
export default { getItem: async (k) => state.storage.get(k) ?? null, setItem: async (k, v) => { state.storage.set(k, v); } };
