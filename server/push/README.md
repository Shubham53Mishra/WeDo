# WeDo push server

The backup for WeDo's notifications, through FCM, using only free plans. Firebase stays on Spark: there are no Cloud Functions.

The phone does the main work: it sets its own exact alarms (`src/utils/alarms.ts` and `src/services/alarms.ts` in the app), which need no server and no internet. This server only sends what a phone can't know about yet:

- Task reminders, coming up and overdue, when the task changed after that phone last set its alarms (`syncedAt` in its registration), for example on another phone. These arrive 5 to 30 minutes late.
- One summary of what is already overdue when a phone signs in.
- The daily reminder for older app versions. New versions set it on the phone and turn this off.

Known limits: a phone sets its 200 soonest alarms and adds more when WeDo is opened; the server treats all of them as set. A task completed on one phone can still remind on another until WeDo is opened there. An alarm is missed if the phone is switched off at that moment.

- `api/run.ts`: called every 5 minutes by cron-job.org with a secret.
- `api/scheduled.ts`: Vercel's own schedule, every 15 minutes, as a backup. It is private and stops after one read when a run finished recently.
- `src/`: what is due and what is sent. Each message is claimed in Firestore first, so both can run without duplicates.

## Free limits (checked 27 Dec 2026)

| Service | Free limit | Used by this |
| --- | --- | --- |
| FCM on Spark | No cost | All messages |
| Firestore on Spark | 50,000 reads and 20,000 writes a day, shared with the app | About 2,200 reads and 300 writes a day when idle, plus about 25 to 50 reads for each task on the day it is due |
| Vercel Schedules on Hobby (beta) | Every 15 minutes, up to 15 minutes late, 5,000 runs a month | About 2,980 runs a month |
| Vercel Functions on Hobby | 4 CPU hours a month, shared by all projects | About 2.5 hours at worst (every run a cold start) |
| cron-job.org | Every minute, 30 second limit | Every 5 minutes |

Vercel can pause a Hobby account that goes over its limits, and that would stop the image server too. If CPU use gets near 4 hours, call `api/run` every 10 minutes instead of 5.

## Setup (needs approval; nothing here is automatic)

1. Google Cloud console, project `wedo-app-ys54u`, IAM > Service accounts: create `wedo-push` with only the roles **Cloud Datastore User** and **Firebase Cloud Messaging API Admin**. Create a JSON key. This repository is public: never put the key in it.
2. Create the Vercel project `wedo-push` from this folder, on the personal account. Add these as Sensitive environment variables for Production:
   - `FIREBASE_SERVICE_ACCOUNT`: the whole JSON key
   - `PUSH_SECRET`: a random text of 32 characters or more
3. Deploy the Firestore rules and indexes and wait until the indexes are ready, then deploy this server. The rules must be live before the new app is installed, or saving a reminder is refused.
4. cron-job.org: a job for `https://<project>.vercel.app/api/run`, every 5 minutes, with the header `Authorization: Bearer <PUSH_SECRET>` and failure emails on. It switches a job off after more than 25 failures.

## Tests

`npm --prefix server/push run build`, then `node tests/with-emulator.js tests/run-all.js` from the project folder.
