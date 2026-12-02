use crate::{is_markdown_file, is_supported_image_file, MAX_TREE_DEPTH, SKIP_DIRS};
use notify::event::{AccessKind, AccessMode, ModifyKind};
use notify::{Event, EventKind, RecommendedWatcher, RecursiveMode, Watcher};
use serde::Serialize;
use std::collections::{BTreeSet, HashSet};
use std::fs;
use std::path::{Component, Path, PathBuf};
use std::sync::mpsc::{self, RecvTimeoutError, Sender};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};

pub const FS_WATCH_EVENT: &str = "fs-watch-event";
const DEBOUNCE_IDLE_MS: u64 = 120;
const DEBOUNCE_MAX_WAIT_MS: u64 = 350;

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FsWatchEvent {
    pub changed_files: Vec<String>,
    pub changed_images: Vec<String>,
    pub folder_changed: bool,
}

#[derive(Clone, Debug)]
struct WatchedFile {
    raw: String,
    raw_path: PathBuf,
    canonical_path: Option<PathBuf>,
    parent_targets: Vec<PathBuf>,
    watch_dirs: Vec<PathBuf>,
}

#[derive(Default)]
struct WatchState {
    watched_files: Vec<WatchedFile>,
    folder_root_raw: Option<PathBuf>,
    folder_root_canonical: Option<PathBuf>,
    watched_dirs: HashSet<PathBuf>,
    watcher: Option<RecommendedWatcher>,
}

#[derive(Default)]
struct PendingBatch {
    changed_files: BTreeSet<String>,
    changed_images: BTreeSet<String>,
    folder_changed: bool,
    needs_dir_resync: bool,
    first_event_at: Option<Instant>,
}

impl PendingBatch {
    fn is_empty(&self) -> bool {
        self.changed_files.is_empty() && self.changed_images.is_empty() && !self.folder_changed
    }

    fn take_event(&mut self) -> Option<FsWatchEvent> {
        if self.is_empty() {
            self.first_event_at = None;
            self.needs_dir_resync = false;
            return None;
        }
        let event = FsWatchEvent {
            changed_files: std::mem::take(&mut self.changed_files).into_iter().collect(),
            changed_images: std::mem::take(&mut self.changed_images).into_iter().collect(),
            folder_changed: self.folder_changed,
        };
        self.folder_changed = false;
        self.needs_dir_resync = false;
        self.first_event_at = None;
        Some(event)
    }
}

pub struct WatchManager {
    state: Arc<Mutex<WatchState>>,
}

impl WatchManager {
    pub fn new(app: AppHandle) -> Self {
        Self::with_emitter(move |payload| {
            let _ = app.emit(FS_WATCH_EVENT, payload);
        })
    }

    fn with_emitter<F>(emit_fn: F) -> Self
    where
        F: Fn(FsWatchEvent) + Send + 'static,
    {
        let state = Arc::new(Mutex::new(WatchState::default()));
        let (tx, rx) = mpsc::channel::<Event>();

        let watcher = create_watcher(tx);
        if let Ok(mut guard) = state.lock() {
            guard.watcher = watcher;
        }

        let worker_state = Arc::clone(&state);
        thread::spawn(move || {
            run_debounce_loop(rx, worker_state, emit_fn);
        });

        Self { state }
    }

    pub fn set_watched_files(&self, paths: Vec<String>) -> Result<(), String> {
        let mut guard = self
            .state
            .lock()
            .map_err(|_| "No se pudo bloquear el monitor de archivos.".to_string())?;

        let mut seen = HashSet::new();
        let mut entries = Vec::new();
        for raw in paths {
            if raw.is_empty() || !seen.insert(raw.clone()) {
                continue;
            }
            entries.push(build_watched_file(raw));
        }

        guard.watched_files = entries;
        sync_directory_watches(&mut guard);
        Ok(())
    }

    pub fn set_watched_folder(&self, root: Option<String>) -> Result<(), String> {
        let mut guard = self
            .state
            .lock()
            .map_err(|_| "No se pudo bloquear el monitor de carpetas.".to_string())?;

        match root {
            Some(r) if !r.trim().is_empty() => {
                let raw_path = PathBuf::from(&r);
                let canonical = fs::canonicalize(&raw_path).ok();
                guard.folder_root_raw = Some(raw_path);
                guard.folder_root_canonical = canonical;
            }
            _ => {
                guard.folder_root_raw = None;
                guard.folder_root_canonical = None;
            }
        }

        sync_directory_watches(&mut guard);
        Ok(())
    }
}

fn create_watcher(tx: Sender<Event>) -> Option<RecommendedWatcher> {
    notify::recommended_watcher(move |res: Result<Event, notify::Error>| {
        if let Ok(event) = res {
            let _ = tx.send(event);
        }
    })
    .ok()
}

fn build_watched_file(raw: String) -> WatchedFile {
    let raw_path = PathBuf::from(&raw);
    let canonical_path = fs::canonicalize(&raw_path).ok();

    let mut parent_targets = Vec::new();
    let mut watch_dirs = Vec::new();

    if let Some(file_name) = raw_path.file_name() {
        if let Some(parent) = raw_path.parent().filter(|p| !p.as_os_str().is_empty()) {
            let raw_parent = parent.to_path_buf();
            push_unique_path(&mut watch_dirs, raw_parent.clone());
            push_unique_path(&mut parent_targets, raw_parent.join(file_name));

            if let Ok(canon_parent) = fs::canonicalize(&raw_parent) {
                push_unique_path(&mut watch_dirs, canon_parent.clone());
                push_unique_path(&mut parent_targets, canon_parent.join(file_name));
            }
        }
    }

    if let Some(ref canon) = canonical_path {
        if let Some(canon_parent) = canon.parent().filter(|p| !p.as_os_str().is_empty()) {
            push_unique_path(&mut watch_dirs, canon_parent.to_path_buf());
        }
        push_unique_path(&mut parent_targets, canon.clone());
    }

    WatchedFile {
        raw,
        raw_path,
        canonical_path,
        parent_targets,
        watch_dirs,
    }
}

fn push_unique_path(list: &mut Vec<PathBuf>, path: PathBuf) {
    if !list.contains(&path) {
        list.push(path);
    }
}

fn collect_folder_watch_dirs(root: &Path, depth: usize, out: &mut HashSet<PathBuf>) {
    if depth > MAX_TREE_DEPTH || !root.is_dir() {
        return;
    }
    out.insert(root.to_path_buf());

    let Ok(entries) = fs::read_dir(root) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_dir() {
            continue;
        }
        let Some(name) = path.file_name().and_then(|n| n.to_str()) else {
            continue;
        };
        if name.starts_with('.') || SKIP_DIRS.contains(&name) {
            continue;
        }
        collect_folder_watch_dirs(&path, depth + 1, out);
    }
}

fn sync_directory_watches(state: &mut WatchState) {
    let mut desired = HashSet::new();

    for wf in &state.watched_files {
        for dir in &wf.watch_dirs {
            if dir.is_dir() {
                desired.insert(dir.clone());
            }
        }
    }

    if let Some(folder_dir) = state
        .folder_root_canonical
        .as_ref()
        .or(state.folder_root_raw.as_ref())
    {
        collect_folder_watch_dirs(folder_dir, 0, &mut desired);
    }

    let Some(watcher) = state.watcher.as_mut() else {
        state.watched_dirs = desired;
        return;
    };

    let to_remove: Vec<PathBuf> = state.watched_dirs.difference(&desired).cloned().collect();
    for dir in to_remove {
        let _ = watcher.unwatch(&dir);
        state.watched_dirs.remove(&dir);
    }

    let to_add: Vec<PathBuf> = desired.difference(&state.watched_dirs).cloned().collect();
    for dir in to_add {
        if watcher.watch(&dir, RecursiveMode::NonRecursive).is_ok() {
            state.watched_dirs.insert(dir);
        }
    }
}

fn should_process_event_kind(kind: &EventKind) -> bool {
    matches!(
        kind,
        EventKind::Create(_)
            | EventKind::Modify(_)
            | EventKind::Remove(_)
            | EventKind::Access(AccessKind::Close(AccessMode::Write))
            | EventKind::Any
    )
}

fn is_tree_affecting_kind(kind: &EventKind) -> bool {
    matches!(
        kind,
        EventKind::Create(_)
            | EventKind::Remove(_)
            | EventKind::Modify(ModifyKind::Name(_))
            | EventKind::Any
    )
}

fn paths_equal(a: &Path, b: &Path) -> bool {
    if a == b {
        return true;
    }
    #[cfg(target_os = "windows")]
    {
        return a
            .to_string_lossy()
            .eq_ignore_ascii_case(&b.to_string_lossy());
    }
    #[cfg(not(target_os = "windows"))]
    false
}

fn matches_watched_file(ev_path: &Path, wf: &WatchedFile) -> bool {
    if paths_equal(ev_path, &wf.raw_path) {
        return true;
    }
    if wf.parent_targets.iter().any(|p| paths_equal(ev_path, p)) {
        return true;
    }
    if let Some(ref canon) = wf.canonical_path {
        if paths_equal(ev_path, canon) {
            return true;
        }
        if let Ok(ev_canon) = fs::canonicalize(ev_path) {
            if paths_equal(&ev_canon, canon) {
                return true;
            }
        }
    }
    false
}

fn is_in_watched_file_dir(ev_path: &Path, watched_files: &[WatchedFile]) -> bool {
    let Some(ev_parent) = ev_path.parent() else {
        return false;
    };
    let ev_parent_canon = fs::canonicalize(ev_parent).ok();
    watched_files.iter().any(|wf| {
        wf.watch_dirs.iter().any(|dir| {
            paths_equal(ev_parent, dir)
                || ev_parent_canon
                    .as_ref()
                    .is_some_and(|canon| paths_equal(canon, dir))
        })
    })
}

fn relative_components_if_within(ev_path: &Path, root: &Path) -> Option<Vec<String>> {
    let rel = ev_path.strip_prefix(root).ok()?;
    let mut parts = Vec::new();
    for comp in rel.components() {
        if let Component::Normal(os) = comp {
            parts.push(os.to_string_lossy().into_owned());
        }
    }
    Some(parts)
}

fn is_relevant_folder_path(ev_path: &Path, state: &WatchState) -> bool {
    let rel = state
        .folder_root_canonical
        .as_ref()
        .and_then(|root| relative_components_if_within(ev_path, root))
        .or_else(|| {
            state
                .folder_root_raw
                .as_ref()
                .and_then(|root| relative_components_if_within(ev_path, root))
        });

    let Some(parts) = rel else {
        return false;
    };
    if parts.is_empty() || parts.len() > MAX_TREE_DEPTH + 1 {
        return false;
    }

    for (idx, part) in parts.iter().enumerate() {
        if part.starts_with('.') {
            return false;
        }
        if idx + 1 < parts.len() && SKIP_DIRS.contains(&part.as_str()) {
            return false;
        }
    }

    if let Some(last) = parts.last() {
        if SKIP_DIRS.contains(&last.as_str()) {
            return false;
        }
    }

    true
}

fn classify_event(event: &Event, state: &WatchState, batch: &mut PendingBatch) {
    if !should_process_event_kind(&event.kind) {
        return;
    }

    let tree_event = is_tree_affecting_kind(&event.kind);

    for ev_path in &event.paths {
        let mut recorded_any = false;

        for wf in &state.watched_files {
            if matches_watched_file(ev_path, wf) {
                batch.changed_files.insert(wf.raw.clone());
                recorded_any = true;
            }
        }

        let relevant_folder = is_relevant_folder_path(ev_path, state);

        if is_supported_image_file(ev_path)
            && (relevant_folder || is_in_watched_file_dir(ev_path, &state.watched_files))
        {
            batch
                .changed_images
                .insert(ev_path.to_string_lossy().into_owned());
            recorded_any = true;
        }

        if tree_event && relevant_folder {
            let is_dir_or_no_ext = ev_path.is_dir() || ev_path.extension().is_none();
            if is_markdown_file(ev_path) || is_dir_or_no_ext {
                batch.folder_changed = true;
                recorded_any = true;
            }
            if ev_path.is_dir() || matches!(event.kind, EventKind::Remove(_)) {
                batch.needs_dir_resync = true;
            }
        }

        if recorded_any && batch.first_event_at.is_none() {
            batch.first_event_at = Some(Instant::now());
        }
    }
}

fn run_debounce_loop<F>(rx: mpsc::Receiver<Event>, state: Arc<Mutex<WatchState>>, emit_fn: F)
where
    F: Fn(FsWatchEvent) + Send + 'static,
{
    let idle_window = Duration::from_millis(DEBOUNCE_IDLE_MS);
    let max_wait = Duration::from_millis(DEBOUNCE_MAX_WAIT_MS);
    let mut batch = PendingBatch::default();

    loop {
        if batch.is_empty() {
            let Ok(first) = rx.recv() else {
                break;
            };
            if let Ok(mut guard) = state.lock() {
                classify_event(&first, &guard, &mut batch);
                if batch.needs_dir_resync {
                    sync_directory_watches(&mut guard);
                    batch.needs_dir_resync = false;
                }
            }
            continue;
        }

        let elapsed = batch
            .first_event_at
            .map(|t| t.elapsed())
            .unwrap_or(Duration::ZERO);
        if elapsed >= max_wait {
            if let Some(payload) = batch.take_event() {
                emit_fn(payload);
            }
            continue;
        }

        let remaining_max = max_wait.saturating_sub(elapsed);
        let timeout = idle_window.min(remaining_max);

        match rx.recv_timeout(timeout) {
            Ok(ev) => {
                if let Ok(mut guard) = state.lock() {
                    classify_event(&ev, &guard, &mut batch);
                    if batch.needs_dir_resync {
                        sync_directory_watches(&mut guard);
                        batch.needs_dir_resync = false;
                    }
                }
            }
            Err(RecvTimeoutError::Timeout) => {
                if let Some(payload) = batch.take_event() {
                    emit_fn(payload);
                }
            }
            Err(RecvTimeoutError::Disconnected) => {
                if let Some(payload) = batch.take_event() {
                    emit_fn(payload);
                }
                break;
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use notify::event::{CreateKind, DataChange, RemoveKind, RenameMode};
    use std::sync::mpsc::channel;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn temp_dir(label: &str) -> PathBuf {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let dir = std::env::temp_dir().join(format!("markleaf_watch_test_{label}_{nanos}"));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn classifies_watched_file_modifications_and_deletions() {
        let dir = temp_dir("classify_file");
        let file = dir.join("nota.md");
        let other = dir.join("otra.md");
        fs::write(&file, "# Inicial").unwrap();
        fs::write(&other, "# Otra").unwrap();

        let file_str = file.to_string_lossy().into_owned();
        let mut state = WatchState::default();
        state.watched_files.push(build_watched_file(file_str.clone()));

        let mut batch = PendingBatch::default();

        // Read/access events must be ignored
        let access_ev = Event::new(EventKind::Access(AccessKind::Read)).add_path(file.clone());
        classify_event(&access_ev, &state, &mut batch);
        assert!(batch.is_empty());

        // Unrelated file modification must be ignored
        let other_ev =
            Event::new(EventKind::Modify(ModifyKind::Data(DataChange::Content))).add_path(other);
        classify_event(&other_ev, &state, &mut batch);
        assert!(batch.is_empty());

        // Watched file modification must be recorded
        let mod_ev = Event::new(EventKind::Modify(ModifyKind::Data(DataChange::Content)))
            .add_path(file.clone());
        classify_event(&mod_ev, &state, &mut batch);
        assert_eq!(batch.changed_files.len(), 1);
        assert!(batch.changed_files.contains(&file_str));

        // Even after deletion on disk, parent_targets keeps matching
        fs::remove_file(&file).unwrap();
        let mut del_batch = PendingBatch::default();
        let rem_ev = Event::new(EventKind::Remove(RemoveKind::File)).add_path(file);
        classify_event(&rem_ev, &state, &mut del_batch);
        assert!(del_batch.changed_files.contains(&file_str));

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn filters_folder_tree_events_respecting_skip_dirs_and_hidden() {
        let dir = temp_dir("classify_folder");
        let canon_dir = fs::canonicalize(&dir).unwrap();
        let mut state = WatchState {
            folder_root_raw: Some(dir.clone()),
            folder_root_canonical: Some(canon_dir.clone()),
            ..Default::default()
        };

        let mut batch = PendingBatch::default();

        // Hidden or SKIP_DIRS paths should not trigger folder_changed
        let ignored_git =
            Event::new(EventKind::Create(CreateKind::File)).add_path(canon_dir.join(".git/a.md"));
        let ignored_nm = Event::new(EventKind::Create(CreateKind::File))
            .add_path(canon_dir.join("node_modules/pkg/README.md"));
        classify_event(&ignored_git, &state, &mut batch);
        classify_event(&ignored_nm, &state, &mut batch);
        assert!(!batch.folder_changed);

        // Creating a markdown file in a valid subdir triggers folder_changed
        let valid_md = Event::new(EventKind::Create(CreateKind::File))
            .add_path(canon_dir.join("docs/nuevo.md"));
        classify_event(&valid_md, &state, &mut batch);
        assert!(batch.folder_changed);

        // Content edit inside folder (not rename/create/remove) does not force folder tree rescan
        let mut edit_batch = PendingBatch::default();
        let content_edit = Event::new(EventKind::Modify(ModifyKind::Data(DataChange::Content)))
            .add_path(canon_dir.join("docs/nuevo.md"));
        classify_event(&content_edit, &state, &mut edit_batch);
        assert!(!edit_batch.folder_changed);

        // Renaming a file inside folder triggers folder_changed
        let rename_ev = Event::new(EventKind::Modify(ModifyKind::Name(RenameMode::Both)))
            .add_path(canon_dir.join("docs/nuevo.md"));
        classify_event(&rename_ev, &state, &mut edit_batch);
        assert!(edit_batch.folder_changed);

        state.folder_root_raw = None;
        state.folder_root_canonical = None;
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn watches_real_filesystem_writes_and_atomic_renames() {
        let dir = temp_dir("real_fs");
        let file = dir.join("live.md");
        fs::write(&file, "# Hola\n").unwrap();
        let file_str = file.to_string_lossy().into_owned();

        let (tx, rx) = channel::<FsWatchEvent>();
        let manager = WatchManager::with_emitter(move |ev| {
            let _ = tx.send(ev);
        });
        manager.set_watched_files(vec![file_str.clone()]).unwrap();

        // Small wait to ensure inotify/FSEvents watch is registered
        thread::sleep(Duration::from_millis(80));

        // Direct write
        fs::write(&file, "# Hola mundo\n").unwrap();
        let ev1 = rx
            .recv_timeout(Duration::from_secs(3))
            .expect("Expected watch event after direct write");
        assert!(ev1.changed_files.contains(&file_str));

        // Atomic write via temp file + rename
        let tmp = dir.join("live.md.tmp");
        fs::write(&tmp, "# Atomico\n").unwrap();
        fs::rename(&tmp, &file).unwrap();

        let mut received_after_rename = false;
        let deadline = Instant::now() + Duration::from_secs(3);
        while Instant::now() < deadline {
            if let Ok(ev) = rx.recv_timeout(Duration::from_millis(500)) {
                if ev.changed_files.contains(&file_str) {
                    received_after_rename = true;
                    break;
                }
            }
        }
        assert!(
            received_after_rename,
            "Expected watch event after atomic rename"
        );

        let _ = fs::remove_dir_all(&dir);
    }
}
