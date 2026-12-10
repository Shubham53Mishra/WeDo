# WeDo

A productivity app (tasks, calendar, goals, notes and analytics) built with **React Native + Expo (SDK 58)** and **Firebase** (Auth, Cloud Firestore, Storage).

## Features

- **Onboarding, Sign up, Log in, Forgot password**: Firebase Email/Password auth with persisted sessions
- **Home**: greeting, daily progress ring, task stats (total / in progress / completed / overdue), quick actions, today's tasks
- **My Tasks**: search, All / Today / Upcoming / Completed filters, priority & category filter, sorting, create / edit / complete / delete
- **Calendar**: week strip, day timeline of events, add / edit / delete events, tasks due that day
- **Goals**: goals with icon & colour, step checklists with progress bars
- **Analytics**: productivity score vs last week, task-completion line chart, category donut, per-day bar chart, goal progress
- **Quick Note**: notes with formatting (bold / italic / underline / strike, bullet & numbered lines), colour tags and image attachments (Firebase Storage)
- **Profile**: avatar upload, stats (tasks, goals, day streak), notifications, appearance (light / dark / system), help & feedback, settings (name, password, delete account)

All data is real-time and stored per user in Firestore.

## Project structure

```
src/
  app/                 Expo Router routes
    (auth)/            welcome, login, signup, forgot-password
    (app)/(tabs)/      home, tasks, calendar, profile (custom tab bar)
    (app)/             analytics, goals, task/[id], event/[id], note, notifications, settings, help
  components/          UI kit, charts, illustrations, tab bar, pickers
  context/             Auth, Theme, real-time Data providers
  services/            Firebase data access (tasks, events, goals, notes, users, storage)
  lib/firebase.ts      Firebase initialisation from env vars
  theme/ utils/ types/
firebase/              Firestore & Storage security rules
```

## Setup

1. **Node.js 22.13+** is recommended (Expo SDK 58 tooling warns on Node 20).
2. `npm install`
3. Create a Firebase project → add a **Web app** → copy its config.
4. `cp .env.example .env` and fill in the `EXPO_PUBLIC_FIREBASE_*` values.
5. In the Firebase console:
   - **Authentication → Sign-in method →** enable **Email/Password**
   - **Firestore Database →** create a database, then paste `firebase/firestore.rules` into **Rules** and publish
   - **Storage →** get started, then paste `firebase/storage.rules` into **Rules** and publish

## Run on an Android phone (Expo Go)

1. Install **Expo Go** from the Play Store.
2. Put the phone and the computer on the **same Wi-Fi network**.
3. `npm start` (runs `expo start --lan`)
4. Scan the QR code in the terminal with Expo Go.

If the phone can't reach the computer, check that the Windows firewall allows Node.js on private networks, or use `npx expo start --tunnel`.
