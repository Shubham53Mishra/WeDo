# WeDo Projects: final corrected plan

Nothing is built, deployed, cleaned up or changed. Work starts only after your explicit approval.

## What changed in this version
- **Account deletion** now locks the account, so other devices can't save anything while it runs or afterwards.
- **Moving a task** is now always two recorded steps, and an interrupted move is remembered.
- **Every operation** has an exact write example and either a history entry or a stated exception.
- **Erased transition:** `isBlanked()` in the last plan did already list `state`, so the transition was possible. It now has its own tests.
- **Shared components** are all listed, with the screens that use them.

# Part 1: How it works

## Data (Firestore, no SQL, migrations or index changes)
Everything sits under `users/{your id}/`.
- **New `projects`:** name, description, status, startAt, dueAt, color, createdAt, completedAt, state, deletedAt, deleteTasks, historyId.
- **New `projectUpdates`:** projectId, worked, tasks, blockers, next, createdAt, historyId.
- **New `projectHistory`:** projectId, itemType, itemId, kind, title, fields, from, to, at.
- **`tasks`:** four optional fields: projectId, progress, historyId, and moveTo for an unfinished move. Old tasks stay valid.
- **Profile:** optional closingAt while an account is being deleted, and a blank closed marker afterwards.
- **Notes, goals, events, feedback:** data and field checks unchanged. Their rules gain one condition, the account lock.

## Project states
- **live**, **archived** (kept, read only), **deleting** (can be resumed), **erased** (blank hidden marker).
- Allowed moves: live to archived, live to deleting, archived to deleting, deleting to erased. Never back.

## Progress
- `progress` is your own number from 0 to 100. Ticking a task never changes it, so reopening restores it.
- A completed task counts as 100% in project totals. With no tasks, a project says "No tasks yet".

# Part 2: Security rules
This is the full proposed text. It **hasn't been compiled or run**, because that's Step 1. Helpers already in your rules and used unchanged: `isAuthenticated`, `isOwner`, `incoming`, `isStr`, `isCloudinaryUrl`, `isOwnPublicId`, `isValidImagePair`, `isNonNegative`, `isRecentMillis`, `createdAtUnchanged`, `hasOnlyAllowedFields`, `hasRequiredFields`, `isValidEvent`, `isValidGoal`, `isValidFormat`, `isValidNote`, `isValidFeedback`.

## 2.1 Lookups
`get` and `exists` see the database before the write. `getAfter` and `existsAfter` see it after the whole write.
```
function me(uid) { return /databases/$(database)/documents/users/$(uid); }
function node(uid, col, id) {
  return /databases/$(database)/documents/users/$(uid)/$(col)/$(id);
}
function isId(v) {   // no slashes or dots
  return v is string && v.size() <= 140 && v.matches('^[A-Za-z0-9_-]+$');
}
// False from the moment account deletion starts, and for good once it ends.
function accountOpen(uid) {
  return !exists(me(uid)) || get(me(uid)).data.get('closingAt', null) == null;
}
function liveBefore(uid, pid) {
  return exists(node(uid, 'projects', pid)) &&
    get(node(uid, 'projects', pid)).data.state == 'live';
}
function liveAfter(uid, pid) {
  return existsAfter(node(uid, 'projects', pid)) &&
    getAfter(node(uid, 'projects', pid)).data.state == 'live';
}
function canCleanUp(uid, pid) {
  return !exists(node(uid, 'projects', pid)) ||
    get(node(uid, 'projects', pid)).data.state in ['deleting', 'erased'];
}
// This same write adds a brand-new history entry for this record.
function hasNewEntry(uid, entryId, pid, type, itemId) {
  return isId(entryId) &&
    !exists(node(uid, 'projectHistory', entryId)) &&
    existsAfter(node(uid, 'projectHistory', entryId)) &&
    entryIsFor(getAfter(node(uid, 'projectHistory', entryId)).data, pid, type, itemId);
}
function entryIsFor(e, pid, type, itemId) {
  return e.projectId == pid && e.itemType == type && e.itemId == itemId;
}
function changedKeys() { return incoming().diff(resource.data).affectedKeys(); }
// The entry lists exactly the fields that changed, apart from historyId.
function listsChanges(e, a, b) {
  return e.fields.size() > 0 && !('historyId' in e.fields) &&
    b.diff(a).affectedKeys().hasAll(e.fields) &&
    b.diff(a).affectedKeys().hasOnly(e.fields.concat(['historyId']));
}
```

## 2.2 Field checks
```
function isOptNumber(v) { return v == null || isNonNegative(v); }
function isOptId(v) { return v == null || isId(v); }
function isValidProject(d) {
  let f = ['name', 'description', 'status', 'startAt', 'dueAt', 'color', 'createdAt',
           'completedAt', 'state', 'deletedAt', 'deleteTasks', 'historyId'];
  return d.keys().hasOnly(f) && d.keys().hasAll(f) &&
    isStr(d.name, d.state == 'erased' ? 0 : 1, 100) && isStr(d.description, 0, 5000) &&
    d.status in ['planning', 'active', 'on_hold', 'completed'] &&
    isOptNumber(d.startAt) && isOptNumber(d.dueAt) && isOptNumber(d.completedAt) &&
    (d.startAt == null || d.dueAt == null || d.dueAt >= d.startAt) &&
    ((d.status == 'completed') == (d.completedAt != null)) &&
    isStr(d.color, 1, 20) && isNonNegative(d.createdAt) && isId(d.historyId) &&
    d.state in ['live', 'archived', 'deleting', 'erased'] &&
    ((d.state == 'live') == (d.deletedAt == null)) &&
    (d.deletedAt == null || d.deletedAt is timestamp) &&
    ((d.state in ['live', 'archived']) == (d.deleteTasks == null)) &&
    (d.deleteTasks == null || d.deleteTasks is bool);
}
// Today's check, plus the four optional fields.
function isValidTask(d) {
  return hasOnlyAllowedFields(['title', 'description', 'priority', 'category', 'dueAt',
      'hasTime', 'completed', 'completedAt', 'imageUrl', 'imagePublicId', 'createdAt',
      'projectId', 'progress', 'historyId', 'moveTo']) &&
    hasRequiredFields(['title', 'description', 'priority', 'category', 'dueAt',
      'hasTime', 'completed', 'completedAt', 'createdAt']) &&
    isStr(d.title, 1, 200) && isStr(d.description, 0, 2000) &&
    d.priority in ['high', 'medium', 'low'] &&
    d.category in ['work', 'personal', 'health', 'learning', 'others'] &&
    isNonNegative(d.dueAt) && d.hasTime is bool && d.completed is bool &&
    ((d.completed == true && isNonNegative(d.completedAt)) ||
     (d.completed == false && d.completedAt == null)) &&
    isValidImagePair(d.get('imageUrl', null), d.get('imagePublicId', null), 'task') &&
    isNonNegative(d.createdAt) &&
    isOptId(d.get('projectId', null)) && isOptId(d.get('historyId', null)) &&
    isOptId(d.get('moveTo', null)) &&
    (d.get('moveTo', null) == null || d.get('projectId', null) == null) &&
    (!('progress' in d) || (d.progress is int && d.progress >= 0 && d.progress <= 100));
}
function isValidUpdate(d) {
  let f = ['projectId', 'worked', 'tasks', 'blockers', 'next', 'createdAt', 'historyId'];
  return d.keys().hasOnly(f) && d.keys().hasAll(f) &&
    isId(d.projectId) && isId(d.historyId) && isStr(d.worked, 1, 5000) &&
    isStr(d.blockers, 0, 2000) && isStr(d.next, 0, 2000) &&
    d.tasks is list && d.tasks.size() <= 20 && isNonNegative(d.createdAt);
}
function isValidEntry(d) {
  let f = ['projectId', 'itemType', 'itemId', 'kind', 'title', 'fields', 'from', 'to', 'at'];
  return d.keys().hasOnly(f) && d.keys().hasAll(f) &&
    isId(d.projectId) && isId(d.itemId) && d.itemType in ['project', 'task', 'update'] &&
    d.kind in ['created', 'edited', 'status', 'archived', 'deleting', 'added',
               'progress', 'completed', 'reopened', 'removed', 'deleted'] &&
    isStr(d.title, 0, 200) && d.fields is list && d.fields.size() <= 20 &&
    d.at == request.time;
}
```

## 2.3 Profile and account lock
```
match /users/{userId} {
  allow read: if isOwner(userId);
  allow create: if isOwner(userId) && isValidProfile(incoming()) &&
    incoming().get('closingAt', null) == null && isRecentMillis(incoming().createdAt);
  allow update: if isOwner(userId) && createdAtUnchanged() && profileStep();
  allow delete: if false;   // a blank closed marker stays, so the lock can't disappear
  // collections 2.4 to 2.8 go here
}
// Today's check, with closingAt added to the allowed list.
function isValidProfile(d) {
  return hasOnlyAllowedFields(['name', 'email', 'photoURL', 'photoPublicId', 'theme',
                               'createdAt', 'closingAt']) &&
    hasRequiredFields(['name', 'email', 'photoURL', 'photoPublicId', 'theme', 'createdAt']) &&
    isStr(d.name, 1, 80) &&
    (d.email == null || (d.email is string && d.email.size() <= 320 &&
                         d.email == request.auth.token.email)) &&
    isValidImagePair(d.photoURL, d.photoPublicId, 'avatar') &&
    d.theme in ['light', 'dark', 'system'] && isNonNegative(d.createdAt);
}
function profileStep() {
  let a = resource.data.get('closingAt', null);
  let b = incoming().get('closingAt', null);
  return !('closedAt' in resource.data) && (
    (a == null && b == null && isValidProfile(incoming())) ||           // normal edit
    ((a == null ? b == request.time : b == null) &&                     // start or cancel
      isValidProfile(incoming()) && changedKeys().hasOnly(['closingAt'])) ||
    (a != null && b == a && isClosed(incoming())));                     // finish
}
function isClosed(d) {
  return d.keys().hasOnly(['createdAt', 'closingAt', 'closedAt']) &&
    d.keys().hasAll(['createdAt', 'closingAt', 'closedAt']) && d.closedAt == request.time;
}
```

## 2.4 Projects
```
match /projects/{pid} {
  allow read: if isOwner(userId);
  allow create: if isOwner(userId) && accountOpen(userId) && isId(pid) &&
    isValidProject(incoming()) && incoming().state == 'live' &&
    isRecentMillis(incoming().createdAt) && recorded(userId, pid);
  allow update: if isOwner(userId) && accountOpen(userId) && isValidProject(incoming()) &&
    createdAtUnchanged() && projectStep(userId, pid, resource.data.state, incoming().state);
  allow delete: if isOwner(userId) && (resource == null || !accountOpen(userId));
}
function recorded(uid, pid) {
  return hasNewEntry(uid, incoming().historyId, pid, 'project', pid);
}
function projectStep(uid, pid, a, b) {
  return (a == 'live' && b == 'live' && recorded(uid, pid)) ||
    (a == 'live' && b in ['archived', 'deleting'] && recorded(uid, pid) &&
      changedKeys().hasOnly(['state', 'deletedAt', 'deleteTasks', 'historyId']) &&
      incoming().deletedAt == request.time &&
      (b == 'archived' || incoming().deleteTasks == true)) ||
    (a == 'archived' && b == 'deleting' && recorded(uid, pid) &&
      changedKeys().hasOnly(['state', 'deleteTasks', 'historyId']) &&
      incoming().deleteTasks == false) ||
    (a == 'deleting' && b == 'erased' && isBlanked());
}
// The only way to "erased". state is in the list because it changes too.
function isBlanked() {
  return changedKeys().hasOnly(['state', 'name', 'description', 'startAt', 'dueAt']) &&
    incoming().name == '' && incoming().description == '' &&
    incoming().startAt == null && incoming().dueAt == null;
}
```

## 2.5 Tasks
```
match /tasks/{tid} {
  allow read: if isOwner(userId);
  allow create: if isOwner(userId) && accountOpen(userId) && isValidTask(incoming()) &&
    isRecentMillis(incoming().createdAt) && incoming().get('moveTo', null) == null &&
    (incoming().get('projectId', null) == null || linked(userId, 'task', tid));
  allow update: if isOwner(userId) && accountOpen(userId) && isValidTask(incoming()) &&
    createdAtUnchanged() && !changedKeys().hasAll(['completed', 'progress']) &&
    taskStep(userId, tid, resource.data.get('projectId', null),
             incoming().get('projectId', null));
  allow delete: if isOwner(userId) && (resource == null ||
    resource.data.get('projectId', null) == null ||
    !liveBefore(userId, resource.data.projectId) || !accountOpen(userId) ||
    hasNewEntry(userId, tid + '_deleted', resource.data.projectId, 'task', tid));
}
function linked(uid, type, id) {
  return liveAfter(uid, incoming().projectId) &&
    hasNewEntry(uid, incoming().historyId, incoming().projectId, type, id);
}
// a = project before, b = project after. Going straight from a to b is refused.
function taskStep(uid, tid, a, b) {
  return (a == null && b == null &&                               // ordinary task
      (incoming().get('moveTo', null) == null || !('moveTo' in changedKeys()))) ||
    (a != null && a == b && linked(uid, 'task', tid)) ||          // any change inside a
    (a == null && b != null && onlyLinkChanges() && linked(uid, 'task', tid)) ||   // joins b
    (a != null && b == null && onlyLinkChanges() &&               // leaves a
      (!liveBefore(uid, a) || hasNewEntry(uid, incoming().historyId, a, 'task', tid)));
}
function onlyLinkChanges() {
  return changedKeys().hasOnly(['projectId', 'historyId', 'moveTo']);
}
```

## 2.6 Project updates
```
match /projectUpdates/{id} {
  allow read: if isOwner(userId);
  allow create: if isOwner(userId) && accountOpen(userId) && isValidUpdate(incoming()) &&
    isRecentMillis(incoming().createdAt) && linked(userId, 'update', id);
  allow update: if isOwner(userId) && accountOpen(userId) && isValidUpdate(incoming()) &&
    createdAtUnchanged() && incoming().projectId == resource.data.projectId &&
    linked(userId, 'update', id);
  allow delete: if isOwner(userId) && (resource == null ||
    canCleanUp(userId, resource.data.projectId) || !accountOpen(userId) ||
    (liveAfter(userId, resource.data.projectId) &&
     hasNewEntry(userId, id + '_deleted', resource.data.projectId, 'update', id)));
}
```

## 2.7 History
```
match /projectHistory/{eid} {
  allow read: if isOwner(userId);
  allow create: if isOwner(userId) && accountOpen(userId) && isValidEntry(incoming()) &&
    (incoming().itemType == 'project'
      ? projectEntryIsTrue(userId, eid, incoming())
      : itemEntryIsTrue(userId, eid, incoming(),
          incoming().itemType == 'task' ? 'tasks' : 'projectUpdates'));
  allow update: if false;
  allow delete: if isOwner(userId) && (resource == null ||
    canCleanUp(userId, resource.data.projectId) || !accountOpen(userId));
}
function projectEntryIsTrue(uid, eid, e) {
  return e.itemId == e.projectId && existsAfter(node(uid, 'projects', e.projectId)) &&
    (e.kind == 'created'
      ? !exists(node(uid, 'projects', e.projectId)) &&
        isCreated(eid, e, getAfter(node(uid, 'projects', e.projectId)).data)
      : exists(node(uid, 'projects', e.projectId)) &&
        isProjectChange(eid, e, get(node(uid, 'projects', e.projectId)).data,
                        getAfter(node(uid, 'projects', e.projectId)).data));
}
function isCreated(eid, e, b) {
  return b.historyId == eid && e.title == b.name && e.fields.size() == 0 &&
    e.from == null && e.to == b.status;
}
function isProjectChange(eid, e, a, b) {
  return b.historyId == eid && a.historyId != eid && e.title == b.name &&
    e.kind == (a.state != b.state ? b.state :          // 'archived' or 'deleting'
      (a.status != b.status ? 'status' : 'edited')) && listsChanges(e, a, b) &&
    e.from == (e.kind == 'status' ? a.status : null) &&
    e.to == (e.kind == 'status' ? b.status : null);
}
function itemEntryIsTrue(uid, eid, e, col) {
  return liveBefore(uid, e.projectId) &&
    (e.kind == 'added' ? wasAdded(uid, eid, e, col)
      : (e.kind == 'deleted' ? wasDeleted(uid, eid, e, col)
        : exists(node(uid, col, e.itemId)) && existsAfter(node(uid, col, e.itemId)) &&
          wasChanged(eid, e, get(node(uid, col, e.itemId)).data,
                     getAfter(node(uid, col, e.itemId)).data)));
}
function wasAdded(uid, eid, e, col) {                  // new, or joins this project
  return existsAfter(node(uid, col, e.itemId)) &&
    isAdded(eid, e, getAfter(node(uid, col, e.itemId)).data) &&
    (!exists(node(uid, col, e.itemId)) ||
     get(node(uid, col, e.itemId)).data.get('projectId', null) != e.projectId);
}
function isAdded(eid, e, b) {
  return b.historyId == eid && b.projectId == e.projectId &&
    e.title == itemTitle(e, b) && noDetails(e);
}
function wasDeleted(uid, eid, e, col) {                // only the old version exists
  return eid == e.itemId + '_deleted' && exists(node(uid, col, e.itemId)) &&
    !existsAfter(node(uid, col, e.itemId)) &&
    isDeleted(e, get(node(uid, col, e.itemId)).data);
}
function isDeleted(e, a) {
  return a.get('projectId', null) == e.projectId &&
    e.title == itemTitle(e, a) && noDetails(e);
}
function wasChanged(eid, e, a, b) {
  return b.historyId == eid && a.get('historyId', null) != eid &&
    a.get('projectId', null) == e.projectId && e.title == itemTitle(e, b) &&
    (e.kind == 'removed'
      ? e.itemType == 'task' && b.get('projectId', null) == null && noDetails(e)
      : b.get('projectId', null) == e.projectId && listsChanges(e, a, b) &&
        e.kind == (e.itemType == 'task' ? taskKind(a, b) : 'edited') &&
        e.from == (e.kind == 'progress' ? a.get('progress', 0) : null) &&
        e.to == (e.kind == 'progress' ? b.get('progress', 0) : null));
}
function taskKind(a, b) {
  return a.completed != b.completed ? (b.completed ? 'completed' : 'reopened')
    : (a.get('progress', 0) != b.get('progress', 0) ? 'progress' : 'edited');
}
function itemTitle(e, d) { return e.itemType == 'task' ? d.title : ''; }
function noDetails(e) { return e.fields.size() == 0 && e.from == null && e.to == null; }
```

## 2.8 Existing collections: only the lock is added
```
match /notes/{noteId} {
  allow read: if isOwner(userId);
  allow create: if isOwner(userId) && accountOpen(userId) &&
    isValidNote(incoming()) && isRecentMillis(incoming().createdAt);
  allow update: if isOwner(userId) && accountOpen(userId) &&
    isValidNote(incoming()) && createdAtUnchanged();
  allow delete: if isOwner(userId);
}
match /goals/{goalId} {
  allow read: if isOwner(userId);
  allow create: if isOwner(userId) && accountOpen(userId) &&
    isValidGoal(incoming()) && isRecentMillis(incoming().createdAt);
  allow update: if isOwner(userId) && accountOpen(userId) &&
    isValidGoal(incoming()) && createdAtUnchanged();
  allow delete: if isOwner(userId);
}
match /events/{eventId} {
  allow read: if isOwner(userId);
  allow create: if isOwner(userId) && accountOpen(userId) &&
    isValidEvent(incoming()) && isRecentMillis(incoming().createdAt);
  allow update: if isOwner(userId) && accountOpen(userId) &&
    isValidEvent(incoming()) && createdAtUnchanged();
  allow delete: if isOwner(userId);
}
match /feedback/{feedbackId} {
  allow create: if isOwner(userId) && accountOpen(userId) && isValidFeedback(incoming());
  allow list, delete: if isOwner(userId);
}
```

## 2.9 Lookups per save, counted by hand without caching
Firebase allows 10 per operation and 20 per grouped write.
- **Note, goal, event or ordinary task:** 2.
- **Create a project:** 10. **Change a project:** 11.
- **Add, edit, leave or join (task), post or edit (update):** 15. No single operation is above 8.
- **Delete a project task:** 14. **Delete an update:** 16, with 9 in one operation.
- Firebase also allows 1,000 rule expressions per request. I'll measure that in testing.
- Lookups count as reads, so each save uses a few more of the free daily reads.

# Part 3: Every operation, its write and its history
One helper makes each change and its entry a single all-or-nothing write.
```
async function record(uid, e, change) {
  const entry = e.id ? userDoc(uid, 'projectHistory', e.id)
                     : doc(userCollection(uid, 'projectHistory'));
  const batch = writeBatch(firestore());
  change(batch, entry.id);
  const { id, ...rest } = e;
  batch.set(entry, { title: '', fields: [], from: null, to: null, ...rest,
                     at: serverTimestamp() });
  await batch.commit();
}
// Short names: P, T, U = project, task, update references. h = new history id.
const proj = { projectId: pid, itemType: 'project', itemId: pid, title: name };
const task = { projectId: pid, itemType: 'task', itemId: tid, title: t.title };
const upd  = { projectId: pid, itemType: 'update', itemId: id };

// Project created
record(uid, { ...proj, kind: 'created', to: 'planning' },
  (b, h) => b.set(P, { ...fields, state: 'live', deletedAt: null, deleteTasks: null, historyId: h }));
// Project edited
record(uid, { ...proj, kind: 'edited', fields: ['dueAt'] },
  (b, h) => b.update(P, { dueAt, historyId: h }));
// Status changed
record(uid, { ...proj, kind: 'status', fields: ['status'], from: 'planning', to: 'active' },
  (b, h) => b.update(P, { status: 'active', historyId: h }));
// Archived ("Keep the work")
record(uid, { ...proj, kind: 'archived', fields: ['state', 'deletedAt'] },
  (b, h) => b.update(P, { state: 'archived', deletedAt: serverTimestamp(), historyId: h }));
// Permanent deletion started (live project)
record(uid, { ...proj, kind: 'deleting', fields: ['state', 'deletedAt', 'deleteTasks'] },
  (b, h) => b.update(P, { state: 'deleting', deletedAt: serverTimestamp(), deleteTasks: true, historyId: h }));
// Permanent deletion started (archived project)
record(uid, { ...proj, kind: 'deleting', fields: ['state', 'deleteTasks'] },
  (b, h) => b.update(P, { state: 'deleting', deleteTasks: false, historyId: h }));
// Erased: no entry (exception 1)
updateDoc(P, { state: 'erased', name: '', description: '', startAt: null, dueAt: null });

// Task created in a project
record(uid, { ...task, kind: 'added' }, (b, h) => b.set(T, { ...fields, projectId: pid, progress: 0, historyId: h }));
// Task progress (edits, completing and reopening follow the same pattern)
record(uid, { ...task, kind: 'progress', fields: ['progress'], from: 40, to: 65 },
  (b, h) => b.update(T, { progress: 65, historyId: h }));
// Task deleted
record(uid, { ...task, id: tid + '_deleted', kind: 'deleted' }, (b) => b.delete(T));

// Update posted, edited, deleted
record(uid, { ...upd, kind: 'added' }, (b, h) => b.set(U, { ...fields, projectId: pid, historyId: h }));
record(uid, { ...upd, kind: 'edited', fields: ['blockers'] }, (b, h) => b.update(U, { blockers, historyId: h }));
record(uid, { ...upd, id: id + '_deleted', kind: 'deleted' }, (b) => b.delete(U));
```

## Exceptions: changes with no history entry
1. **Deleting to erased.** The history must be empty by then. The marker's state and deletion time are the record.
2. **Cleanup deletes** for a project being deleted. The "deleting" entry covers them until it's removed too.
3. **Unlinking tasks from an archived project.** The "archived" entry covers them.
4. **Account deletion.** Everything goes, including history.
5. **Giving up an unfinished move.** It changes only an ordinary task.

# Part 4: Moving a task between projects
```
// Step 1: leave A. The task becomes an ordinary task and remembers B.
record(uid, { projectId: A, itemType: 'task', itemId: tid, title: t.title, kind: 'removed' },
  (b, h) => b.update(T, { projectId: null, moveTo: B, historyId: h }));
// Step 2: join B.
record(uid, { projectId: B, itemType: 'task', itemId: tid, title: t.title, kind: 'added' },
  (b, h) => b.update(T, { projectId: B, moveTo: null, historyId: h }));
// If B is no longer live: stay an ordinary task.
updateDoc(T, { moveTo: null });
```
- **Stopped before step 1:** the task is still in A.
- **Stopped between the steps:** it's an ordinary task with all its details and progress. The app finishes step 2 when it next opens. Until then it can show in Calendar and Tasks like any ordinary task.
- **A is archived or deleted after step 1:** no effect, because the task has already left.
- **A is archived before step 1:** the task leaves without a new entry, then joins B.
- **B is archived, deleted or missing at step 2:** refused. The task stays ordinary and the app tells you.
- **A's "Delete everything" starts before step 1:** whichever reaches the server first wins. If the deletion does, the task is deleted as you confirmed. That's the only case where it goes.

# Part 5: Deletion

## Who guarantees what
- **Rules enforce:**
  - Only the owner can do any of this.
  - "Erased" is reachable only from "deleting", only with the fields cleared.
  - Normal project deletion can never remove the marker.
  - Nothing can be added to a project that isn't live.
  - Nothing can be created or edited while an account is closing or closed.
- **The app performs:** deleting the records, checking with the server that none are left, retrying, and only then marking a project erased or an account closed.
- **Only a trusted server can guarantee:** that cleanup really was complete, even with a modified app, and that the blank markers are removed too.
- **One thing you asked for that rules can't do:** stop the owner's own modified app from marking a deleting project erased too early. Rules can't see whether a collection is empty. Other people can't do it, a live project can't skip to it, and the marker stays, so the normal app finds and removes the leftovers.
- The blank marker is the safest option without a server. No paid plan, server, credentials or deployment is part of this plan.

## "Delete everything"
1. You type the project name. The app must be online.
2. One write sets "deleting" and adds its history entry.
3. The app asks the **server** for up to 200 updates, tasks and history entries of this project.
4. It deletes updates, then tasks, then history, one record per request, 20 at a time. For an archived project, leftover tasks are unlinked instead.
5. It repeats 3 and 4 until the server returns nothing for all three.
6. It turns the project into the blank marker.
- **Limits:** single requests avoid the 500-write batch limit. The free plan allows 20,000 deletes a day, and deletion resumes if that runs out.
- **Retries:** after 2, 4, 8, 16 and 30 seconds. If a full pass removes nothing, it shows "Deletion not finished" and "Try again". Deleting something already gone counts as done.
- **Offline:** the server check fails, so saved phone data never counts as proof.
- **Interrupted in 3 to 6, even after the last check:** the project still says deleting. The app continues from step 3 when it next opens.
- **Two devices:** a second start or finish is refused, then that device reads the state and joins in or stops.
- **"Keep the work":** archive first, then unlink tasks one by one. If interrupted, the app continues. Nothing is deleted.

## Deleting an account
1. Confirm the password.
2. Set `closingAt`. **From here the rules refuse every create and edit in every collection, from every device.** Only deletes and the steps below are allowed.
3. Delete images.
4. Delete updates, project tasks, history, ordinary tasks, events, goals, notes and feedback.
5. Check on the server that all of them are empty. Wait 10 seconds and check again. If anything is left, go back to 4.
6. Delete the project records, and check again.
7. Delete images once more.
8. Replace the profile with a blank closed marker: no name, email or photo, only three timestamps.
9. Confirm the password again in the background, then delete the sign-in.
- **Why a marker stays:** a second phone can stay signed in for up to an hour after the sign-in is deleted. Without the marker, the lock would vanish and it could save again.
- **On the second device:** its saves fail with the error message the app already shows. No Notes, Goals or Calendar screen changes.
- **Saved offline on a second device:** refused when it reconnects.
- **Interrupted after 2:** Home says "Account deletion didn't finish", with "Continue in Settings" or "Keep my account". Keeping it removes the lock. What's already deleted can't come back.
- **Cancelled on one device while another is deleting:** step 8 confirms that its own lock is still there, and stops if not.
- **Image server fails at 3:** nothing in Firestore is deleted and the lock is removed. That's what would happen today, because the Cloudinary keys are missing.
- **Interrupted after 8:** the sign-in works, the account is empty and locked, and deleting again finishes it.

## What still isn't guaranteed
- A modified app can skip steps or cancel the lock for its own account. Only a server can prevent that.
- Firebase doesn't document whether a rule's lookup is locked together with the save. The second check in step 5 covers a save that slips through in that instant.
- Photo uploads go through the image server, which doesn't know about the lock. A photo uploaded in the last moments could remain there.
- **The new rules and the new app must go live together.** Under the new rules, today's app couldn't remove the profile at the end of account deletion.

# Part 6: Keeping Calendar, Notes and Goals unchanged

## Strategy
- **Separate lists:** `useData().tasks` contains only tasks without a project, exactly the same shape as today. Project tasks go into a new `projectTasks` list, read only by Home and project screens.
- **So Calendar, Tasks, Notifications and Analytics never receive a project task.** No names, controls or behaviour can appear there.
- **No edits** to any shared component, the task form, the + menu or the tab bar. Project screens use them as they are, or have their own parts.
- Adding an existing task to a project removes it from Calendar and Tasks. Taking it out brings it back. The app says so first.
- Projects open from Home and Profile, not the + menu, because that also opens over Calendar.

## Shared parts and who uses them
**Not edited:**
- `TaskItem`: Calendar, Home, Tasks, Notifications, task form
- `AppText`, `Screen`, `Header`, `States`: nearly every screen, including Calendar, Notes and Goals
- `Button`: Calendar, Profile, Tasks, Goals, task and event forms, Settings, Help, sign-in
- `Select`: Profile, Tasks, Notes, Goals, task and event forms
- `TextField`: Goals, task and event forms, Settings, Help, sign-in
- `CheckBox`: Goals, `TaskItem`, Home's timeline
- `Sheet`: Profile, Tasks, + menu, date and photo pickers
- `Chips`: Tasks, Analytics
- `Tally`: Home, Analytics, Goals
- `DateTimeField`: task and event forms
- `ImageField`, `ImageSourceSheet`: Notes, task form, Profile, Settings
- `IconTile`: Goals, Notifications, + menu
- `Avatar`: Home, Profile, Settings
- `TabBar`, `AddSheet`, `StatusStrip`, `BrandMark`, `WeekStrip`, all chart parts
- `data.ts`, `taskActions.ts`, `images.ts`, `imageDraft.ts`, `stats.ts`, `date.ts`, `day.ts`, `useNow`, `ThemeContext`, `AuthContext`, theme files

**Edited, and who uses them:**
- `DataContext`: Calendar, Home, Profile, Tasks, Analytics, Goals, Notes, Notifications, task and event forms. Only adds lists. Tests compare the old lists exactly.
- `collections.ts`: used by `DataContext`, `data.ts` and `users.ts`. Only adds functions.
- `users.ts`: Settings, Profile, sign-in and error messages. Only account deletion and the profile's new marks change.
- `types/index.ts`: types only, additions only.
- `Timeline`, `UpdateComposer`, `activity.ts`: Home only.

## How regression tests protect them
- Every unedited file must match its checksum from before the work.
- The same scripted actions run before and after, with and without projects, on each screen. Screenshots must match and saved records must have the same fields.

# Part 7: Final test cases
All run in the Firebase emulator with the made-up project `demo-wedo`, which can't reach live Firebase.

**Access**
- **S1.** Signed out: read, list, create, edit, delete on every collection. Refused.
- **S2.** User B does the same to A's data, in all four project states. Refused.
- **S3.** Searches across all users. Refused.
- **S4.** User B links a task, update or entry to A's project id. Refused.
- **S5.** Ids with slashes or dots. Refused.
- **S6.** Every normal action by the owner. Allowed.

**Project states**
- **P1.** Read an archived project, its updates and history. Allowed.
- **P2.** Link a task or update to an archived, deleting, erased or missing project. Refused.
- **P3.** Edit an archived project, its updates or its history. Refused.
- **P4.** Every state change not on the allowed list. Refused.

**Erased transition**
- **E1.** Deleting to erased with all four fields cleared. Allowed.
- **E2.** Same with name, description, start date or deadline left in, one at a time. Refused.
- **E3.** Same while also changing status, colour, deletion time or anything else. Refused.
- **E4.** Live or archived straight to erased. Refused.
- **E5.** Signed out, or user B. Refused.
- **E6.** Erased back to any state, or given a name again. Refused.
- **E7.** Delete the marker in any state while the account is open. Refused.
- **E8.** The app never marks erased while the server still returns a record, including after a failed or offline check.

**History**
- **H1.** Every operation in Part 3 with its entry, then without. Allowed, then refused.
- **H2.** Entry with no real change, or a wrong project, record, kind, title, field list, old or new value. Refused.
- **H3.** Reuse or edit an entry, delete one from a live or archived project, or choose its time. Refused.
- **H4.** Hide a title change while linking a task. Refused.
- **H5.** Archive a project and quietly delete its task in one write. Refused.
- **H6.** Two devices change the same progress. The outdated one is refused, with nothing half-saved.
- **H7.** Complete at 60%, then reopen. Counts as 100%, then 60%, with two entries.
- **H8.** Each exception in Part 3 works without an entry, and only in its stated situation.

**Moving a task**
- **M1.** Normal move. Each project has its entry, and every other field is unchanged.
- **M2.** Straight from A to B in one write. Refused.
- **M3.** Stop before step 1, between the steps and after step 2, then reopen. Always ends in B, with no duplicate entries.
- **M4.** Between the steps, A is archived, deleting or erased. The task survives and joins B.
- **M5.** Between the steps, B is archived, deleting or erased. The task stays ordinary.
- **M6.** A is archived before step 1.
- **M7.** A's deletion and step 1 at the same moment. The task is either safe or deleted with A, never half-linked.
- **M8.** The task is edited or ticked between the steps. The change is kept.

**Fields**
- **F1.** Progress of -1, 101, 50.5 or text. Refused.
- **F2.** Wrong status, extra or missing fields, long text, deadline before start, changed creation time. Refused.
- **F3.** Completion and progress in one save. Refused.
- **F4.** Lookups and expressions stay within Firebase's limits.

**Attempts to bypass cleanup**
- **V1.** A modified app marks a deleting project erased with records left. The rules allow it. The marker stays, and the normal app removes the leftovers.
- **V2.** Add records to a deleting or erased project. Refused.
- **V3.** Delete history or updates of a live project without starting deletion. Refused.
- **V4.** Set a false closing time. Refused.

**Deleting a project**
- **D1.** "Keep": updates and history readable, tasks unlinked, progress unchanged.
- **D2.** "Delete everything": nothing left but the marker. Other projects and tasks identical.
- **D3.** Stop at every step, including after the last check, then reopen. Always finishes.
- **D4.** Two devices delete together, from the start and at different steps.
- **D5.** A second device adds a task during deletion, online and after being offline. Refused.
- **D6.** 501, 750, 1,001 and 2,500 records. All removed.
- **D7.** One record keeps failing. It stops, says so, and a retry finishes.
- **D8.** Permanently delete an archived project with a leftover task. The task is kept.
- **D9.** Wrong name typed. Nothing happens.

**Account lock and deletion**
- **C1.** After `closingAt`, a second device creates and edits in all eight collections, and edits the profile. All refused.
- **C2.** The same after the account is closed, with a sign-in that still works. Refused.
- **C3.** Saves queued offline before the lock, sent after it. Refused.
- **C4.** Saves sent at the same instant as the lock. Either refused, or found and deleted.
- **C5.** Delete or change the closed marker. Refused.
- **C6.** "Keep my account" lets normal saving work again.
- **C7.** Cancel on one device while another deletes. The other stops before closing the account.
- **A1.** Accounts A and B hold every type of data. Delete A from Settings. Every collection under A is empty when read with rules bypassed, only the blank marker is left, and the sign-in is gone.
- **A2.** B's records are identical, and B can sign in.
- **A3.** Stop at each of the 9 steps, reopen and continue. Same result.
- **A4.** Wrong password, or the image server failing. No Firestore data deleted, lock removed.
- **A5.** The app never closes the account while the server still returns any record.
- **A6.** A deletion long enough to need a fresh sign-in finishes.
- **A7.** A collection missing from the delete list makes the test fail.

**Existing features**
- **R1.** Calendar: month, day list, ticking, adding, opening. Same as before, and no project task ever appears.
- **R2.** Notes: create, edit, format, delete. Same as before, and no project update appears.
- **R3.** Goals: create, steps, progress, delete. Same as before.
- **R4.** Tasks, Analytics, Notifications, Settings, Help, + menu and sign-in. Same as before.
- **R5.** Every save today's app makes works under the new rules, except the final profile removal noted in Part 5.
- **R6.** Checksums of every excluded file.
- **R7.** All existing tests, light and dark, 320px, TypeScript and lint.

**Needs real services:** Cloudinary deletion, the Vercel image server and its missing keys, and live Firebase limits.

# Part 8: UI design
- **Style:** the approved coral, aubergine, font, spacing and controls. No gradients, shadows or new colours. One coral block per screen, with space and type instead of boxes.
- **Work bar:** one segment per task, filled to its own progress. Above 24 tasks it becomes one continuous bar. A thin second line shows time used.
- Every screen gets designed empty, loading, error, dark and 320px versions, and 44px touch targets.
```
PROJECTS                          PROJECT DETAILS
<-                        (+)     <-                  (edit) (...)
Projects                          Website redesign
3 active, 1 due this week         Active v        Dec 1 to Dec 23
Active Planning On hold Completed +- coral ----------------------+
+- coral: nearest deadline ---+   | 62%              5 days left |
| Website redesign 5 days left|   | Work [###][###][#  ][   ]    |
| 62% [###][###][#  ][   ]    |   | Time --------------o---      |
| Next: Review homepage copy  |   | 3 of 5 done, 1 overdue       |
+-----------------------------+   +------------------------------+
Mobile app launch         35%     Next deadline: Homepage copy
[###][#  ][   ]    Due Jan 20     Work     Updates     History
From deleted projects (2)   >
```
- **Create and edit:** one calm form with name, description, dates side by side, status and colour. Delete sits at the bottom, away from Save.
- **Work:** quick add, "Add an existing task", then Overdue, Today, Upcoming and Completed. Each row shows tick, title, time, priority and progress.
- **Project task form:** looks like the normal task form, plus project and progress.
- **Progress control:** a sheet with a large number, a draggable bar, minus and plus 5, and exact entry. Saves once.
- **Updates:** a journal, newest first, with completed tasks, a marked "Blocked by" line and "Next". Only "What did you work on?" is required. Filter by blockers.
- **History:** grouped by day, for example "Progress 40% to 65%". Filters: All, Tasks, Updates, Changes.
- **Project picker:** a sheet with search, colour dot, name and deadline.
- **From deleted projects:** read-only updates and history, with "Delete permanently" at the end.
- **Home:** "Active projects" below the update box, up to three, each with a work bar and deadline. With none, one line: "Start a project". Today's count, the coral card, "Still to do" and Activity include project tasks, with the same look and position. "All tasks" totals count ordinary tasks, to match the Tasks tab. The update box gains a "Project" choice only when projects exist.

# Part 9: Files

**Edited**
- `firebase/firestore.rules`
- `src/types/index.ts`
- `src/services/collections.ts`, `src/services/users.ts`
- `src/context/DataContext.tsx`
- `src/utils/activity.ts`, `src/components/home/Timeline.tsx`, `src/components/home/UpdateComposer.tsx`
- `src/app/(app)/(tabs)/index.tsx` (Home), `src/app/(app)/(tabs)/profile.tsx` (one "Projects" row)

**Added**
- `src/app/(app)/projects/index.tsx`, `src/app/(app)/projects/[id].tsx`, `src/app/(app)/projects/task/[id].tsx`
- `src/services/`: `projects.ts`, `projectTasks.ts`, `projectHistory.ts`, `projectDeletion.ts`
- `src/utils/projects.ts`, `src/hooks/useProjectHistory.ts`
- `src/components/projects/`: ProjectForm, ProjectRow, ProjectTaskRow, ProjectTaskForm, WorkBar, WorkTab, UpdatesTab, UpdateForm, HistoryTab, ProgressSheet, ProjectPicker, DeleteProjectSheet

**Excluded, must stay identical**
- **Screens:** Calendar, Notes, Goals (list and detail), Tasks, task form, event form, Analytics, Notifications, Settings, Help, all sign-in screens and every layout file.
- **Shared parts:** everything under "Not edited" in Part 6.
- **Project setup:** image server, `.env`, `app.json`, `package.json`, `firebase.json` and dependencies.
- Settings' file stays the same, but its "Delete account" button uses the safer steps in Part 5.

# Part 10: Live data, order and approval
- **The 14 records** stay as they are: 7 in `pHtC…dCo1` and 7 in `tZZ2…suo1`. No cleanup and no live test data.
1. Write and test the rules in the emulator, in a separate copy.
2. Build the feature in that copy, connected only to the emulator.
3. Run every test, then send you the results and screenshots of every new screen.
4. **Stop.** Deploying rules, moving the feature into your project, committing, pushing, cleanup and any server each need their own approval.
- The emulator probably needs a newer Java than version 17. If so, I'd download a portable copy to my temporary folder, with no system install.

**End of document (Part 10 of 10).**
