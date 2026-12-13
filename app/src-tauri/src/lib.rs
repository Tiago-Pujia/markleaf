mod watcher;

use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::{window::Color, Emitter, Manager};
#[cfg(any(target_os = "windows", target_os = "macos"))]
use tauri::window::{Effect, EffectsBuilder};
#[cfg(target_os = "macos")]
use tauri::window::EffectState;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TreeNode {
    name: String,
    path: String,
    is_dir: bool,
    children: Vec<TreeNode>,
}

#[derive(Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CliStartup {
    files: Vec<String>,
    folder: Option<String>,
}

#[derive(Default)]
struct StartupQueueState {
    frontend_ready: Mutex<bool>,
    pending: Mutex<Vec<CliStartup>>,
}

pub(crate) const SKIP_DIRS: &[&str] = &[".git", "node_modules", "target", "dist", ".next", ".venv"];
pub(crate) const MAX_TREE_DEPTH: usize = 6;
const MAX_IMAGE_BYTES: u64 = 25 * 1024 * 1024;
const IMAGE_EXTENSIONS: &[&str] = &[
    "png", "jpg", "jpeg", "gif", "webp", "svg", "avif", "bmp", "ico", "jfif",
];

pub(crate) fn is_supported_image_file(path: &Path) -> bool {
    let Some(ext) = path.extension().and_then(|e| e.to_str()) else {
        return false;
    };
    IMAGE_EXTENSIONS.contains(&ext.to_ascii_lowercase().as_str())
}

fn decode_percent(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let Ok(hex) = std::str::from_utf8(&bytes[i + 1..i + 3]) {
                if let Ok(val) = u8::from_str_radix(hex, 16) {
                    out.push(val);
                    i += 3;
                    continue;
                }
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn strip_file_scheme(raw: &str) -> Option<String> {
    if raw.len() < 7 || !raw[..7].eq_ignore_ascii_case("file://") {
        return None;
    }
    let rest = &raw[7..];
    let without_host = if rest.len() >= 10 && rest[..10].eq_ignore_ascii_case("localhost/") {
        &rest[9..]
    } else {
        rest
    };
    let mut decoded = decode_percent(without_host);
    let b = decoded.as_bytes();
    if b.len() >= 3 && b[0] == b'/' && b[1].is_ascii_alphabetic() && b[2] == b':' {
        decoded.remove(0);
    }
    Some(decoded)
}

fn strip_url_suffix(raw: &str) -> &str {
    match raw.find(['?', '#']) {
        Some(idx) => &raw[..idx],
        None => raw,
    }
}

fn expand_home(raw: &str) -> PathBuf {
    if raw == "~" || raw.starts_with("~/") || raw.starts_with("~\\") {
        if let Some(home) = std::env::var_os("HOME").or_else(|| std::env::var_os("USERPROFILE")) {
            let mut path = PathBuf::from(home);
            if raw.len() > 2 {
                path.push(&raw[2..]);
            }
            return path;
        }
    }
    PathBuf::from(raw)
}

fn resolve_single_candidate(path_str: &str, base_path: Option<&str>) -> Option<PathBuf> {
    if path_str.is_empty() {
        return None;
    }
    let candidate = expand_home(path_str);
    let joined = if candidate.is_absolute() {
        candidate
    } else if let Some(base) = base_path {
        let base_dir = Path::new(base).parent()?;
        base_dir.join(&candidate)
    } else {
        return None;
    };
    let canonical = fs::canonicalize(&joined).ok()?;
    if canonical.is_file() {
        Some(canonical)
    } else {
        None
    }
}

fn resolve_local_image_path(src: &str, base_path: Option<&str>) -> Result<PathBuf, String> {
    let trimmed = src.trim();
    let unwrapped = trimmed
        .strip_prefix('<')
        .and_then(|s| s.strip_suffix('>'))
        .unwrap_or(trimmed)
        .trim();

    if unwrapped.is_empty() {
        return Err("Ruta de imagen vacía.".into());
    }

    let lower = unwrapped.to_ascii_lowercase();
    if lower.starts_with("http://")
        || lower.starts_with("https://")
        || lower.starts_with("data:")
        || lower.starts_with("blob:")
        || lower.starts_with("javascript:")
        || lower.starts_with("vbscript:")
    {
        return Err("La ruta no corresponde a un archivo local.".into());
    }

    let base_candidate = strip_file_scheme(unwrapped).unwrap_or_else(|| unwrapped.to_string());
    let no_suffix = strip_url_suffix(&base_candidate).to_string();
    let decoded = decode_percent(&base_candidate);
    let decoded_no_suffix = strip_url_suffix(&decoded).to_string();

    for candidate in [&base_candidate, &no_suffix, &decoded, &decoded_no_suffix] {
        if let Some(resolved) = resolve_single_candidate(candidate, base_path) {
            return Ok(resolved);
        }
    }

    Err(format!("No se encontró la imagen local '{unwrapped}'."))
}

fn read_local_image_bytes(src: &str, base_path: Option<&str>) -> Result<Vec<u8>, String> {
    let path = resolve_local_image_path(src, base_path)?;
    if !is_supported_image_file(&path) {
        return Err("Formato de imagen no soportado.".into());
    }
    let meta = fs::metadata(&path).map_err(|err| format!("No se pudo leer '{src}': {err}"))?;
    if meta.len() > MAX_IMAGE_BYTES {
        return Err("La imagen supera el límite de 25 MB.".into());
    }
    fs::read(&path).map_err(|err| format!("No se pudo leer '{src}': {err}"))
}

fn resolve_local_markdown_target(target: &str, base_path: Option<&str>) -> Result<String, String> {
    let trimmed = target.trim();
    let unwrapped = trimmed
        .strip_prefix('<')
        .and_then(|s| s.strip_suffix('>'))
        .unwrap_or(trimmed)
        .trim();

    if unwrapped.is_empty() {
        return Err("Ruta de archivo vacía.".into());
    }

    let lower = unwrapped.to_ascii_lowercase();
    if lower.starts_with("http://")
        || lower.starts_with("https://")
        || lower.starts_with("mailto:")
        || lower.starts_with("javascript:")
        || lower.starts_with("vbscript:")
        || lower.starts_with("data:")
    {
        return Err("El enlace no corresponde a un archivo local.".into());
    }

    let base_candidate = strip_file_scheme(unwrapped).unwrap_or_else(|| unwrapped.to_string());
    let decoded = decode_percent(&base_candidate);

    for candidate in [&base_candidate, &decoded] {
        if let Some(resolved) = resolve_single_candidate(candidate, base_path) {
            if is_markdown_file(&resolved) {
                return Ok(resolved.to_string_lossy().into_owned());
            }
            return Err("El enlace no apunta a un archivo Markdown soportado.".into());
        }
    }

    Err(format!("No se encontró el archivo '{unwrapped}'."))
}

pub(crate) fn is_markdown_file(path: &Path) -> bool {
    let Some(ext) = path.extension().and_then(|e| e.to_str()) else {
        return false;
    };
    matches!(
        ext.to_ascii_lowercase().as_str(),
        "md" | "markdown" | "mdx" | "txt"
    )
}

fn scan_directory(dir: &Path, depth: usize) -> Vec<TreeNode> {
    if depth > MAX_TREE_DEPTH {
        return Vec::new();
    }

    let Ok(entries) = fs::read_dir(dir) else {
        return Vec::new();
    };

    let mut dirs = Vec::new();
    let mut files = Vec::new();

    for entry in entries.flatten() {
        let path = entry.path();
        let Some(name_os) = path.file_name() else {
            continue;
        };
        let name = name_os.to_string_lossy().into_owned();

        if name.starts_with('.') {
            continue;
        }

        if path.is_dir() {
            if SKIP_DIRS.contains(&name.as_str()) {
                continue;
            }
            let children = scan_directory(&path, depth + 1);
            if !children.is_empty() {
                dirs.push(TreeNode {
                    name,
                    path: path.to_string_lossy().into_owned(),
                    is_dir: true,
                    children,
                });
            }
        } else if is_markdown_file(&path) {
            files.push(TreeNode {
                name,
                path: path.to_string_lossy().into_owned(),
                is_dir: false,
                children: Vec::new(),
            });
        }
    }

    dirs.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    files.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    dirs.extend(files);
    dirs
}

#[tauri::command]
fn read_markdown_file(path: String) -> Result<String, String> {
    fs::read_to_string(&path).map_err(|err| format!("No se pudo leer '{path}': {err}"))
}

#[tauri::command]
fn file_exists(path: String) -> bool {
    Path::new(&path).is_file()
}

#[tauri::command]
fn set_watched_files(
    watcher: tauri::State<'_, watcher::WatchManager>,
    paths: Vec<String>,
) -> Result<(), String> {
    watcher.set_watched_files(paths)
}

#[tauri::command]
fn set_watched_folder(
    watcher: tauri::State<'_, watcher::WatchManager>,
    root: Option<String>,
) -> Result<(), String> {
    watcher.set_watched_folder(root)
}

#[tauri::command]
fn resolve_local_markdown_path(target: String, base_path: Option<String>) -> Result<String, String> {
    resolve_local_markdown_target(&target, base_path.as_deref())
}

#[tauri::command]
async fn read_local_image(
    src: String,
    base_path: Option<String>,
) -> Result<tauri::ipc::Response, String> {
    let bytes = tauri::async_runtime::spawn_blocking(move || {
        read_local_image_bytes(&src, base_path.as_deref())
    })
    .await
    .map_err(|err| format!("Error al cargar la imagen: {err}"))??;

    Ok(tauri::ipc::Response::new(bytes))
}

#[tauri::command]
fn write_markdown_file(path: String, content: String) -> Result<(), String> {
    let target = PathBuf::from(&path);
    if let Some(parent) = target.parent() {
        if !parent.as_os_str().is_empty() && !parent.exists() {
            fs::create_dir_all(parent)
                .map_err(|err| format!("No se pudo crear el directorio padre: {err}"))?;
        }
    }
    fs::write(&target, content).map_err(|err| format!("No se pudo guardar '{path}': {err}"))
}

#[tauri::command]
fn create_markdown_file(path: String) -> Result<(), String> {
    let target = PathBuf::from(&path);
    if target.exists() {
        return Err(format!("El archivo '{path}' ya existe."));
    }
    if let Some(parent) = target.parent() {
        if !parent.as_os_str().is_empty() && !parent.exists() {
            fs::create_dir_all(parent)
                .map_err(|err| format!("No se pudo crear el directorio padre: {err}"))?;
        }
    }
    fs::write(&target, "").map_err(|err| format!("No se pudo crear '{path}': {err}"))
}

#[tauri::command]
fn list_folder_tree(root: String) -> Result<Vec<TreeNode>, String> {
    let path = PathBuf::from(&root);
    if !path.is_dir() {
        return Err(format!("'{root}' no es una carpeta válida."));
    }
    Ok(scan_directory(&path, 0))
}

fn parse_startup_args<S: AsRef<str>>(args: &[S], base_dir: Option<&Path>) -> CliStartup {
    let mut files = Vec::new();
    let mut folder = None;

    for arg in args.iter().skip(1) {
        let raw = arg.as_ref().trim();
        if raw.is_empty() {
            continue;
        }
        let candidate = strip_file_scheme(raw).unwrap_or_else(|| raw.to_string());
        let raw_path = expand_home(&candidate);
        let resolved = if raw_path.is_relative() {
            match base_dir {
                Some(base) => base.join(&raw_path),
                None => raw_path,
            }
        } else {
            raw_path
        };

        if !resolved.exists() && candidate.starts_with('-') {
            continue;
        }

        let canonical = resolved.canonicalize().unwrap_or(resolved);
        let normalized = canonical.to_string_lossy().into_owned();

        if canonical.is_file() {
            if !files.contains(&normalized) {
                files.push(normalized);
            }
        } else if canonical.is_dir() && folder.is_none() {
            folder = Some(normalized);
        }
    }

    CliStartup { files, folder }
}

fn focus_main_window(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

#[tauri::command]
fn get_cli_startup(state: tauri::State<'_, StartupQueueState>) -> CliStartup {
    let args: Vec<String> = std::env::args().collect();
    let mut startup = parse_startup_args(&args, None);

    let mut ready_guard = state.frontend_ready.lock().unwrap_or_else(|e| e.into_inner());
    *ready_guard = true;

    let mut pending_guard = state.pending.lock().unwrap_or_else(|e| e.into_inner());
    for queued in pending_guard.drain(..) {
        for file in queued.files {
            if !startup.files.contains(&file) {
                startup.files.push(file);
            }
        }
        if startup.folder.is_none() {
            startup.folder = queued.folder;
        }
    }

    startup
}

#[tauri::command]
fn set_window_glass(window: tauri::WebviewWindow, mode: String) -> Result<(), String> {
    let _ = window.set_background_color(Some(Color(0, 0, 0, 0)));

    #[cfg(target_os = "windows")]
    {
        if mode == "glass-dark" || mode == "glass-light" {
            let tint = if mode == "glass-dark" {
                Color(14, 18, 26, 150)
            } else {
                Color(246, 248, 252, 165)
            };
            let _ = window.set_effects(
                EffectsBuilder::new()
                    .effect(Effect::Acrylic)
                    .color(tint)
                    .build(),
            );
        } else {
            let _ = window.set_effects(EffectsBuilder::new().clear_effects().build());
        }
    }

    #[cfg(target_os = "macos")]
    {
        if mode == "glass-dark" || mode == "glass-light" {
            let _ = window.set_effects(
                EffectsBuilder::new()
                    .effect(Effect::HudWindow)
                    .state(EffectState::Active)
                    .build(),
            );
        } else {
            let _ = window.set_effects(EffectsBuilder::new().clear_effects().build());
        }
    }

    #[cfg(target_os = "linux")]
    let _ = &mode;

    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(StartupQueueState::default())
        .plugin(tauri_plugin_single_instance::init(|app, args, cwd| {
            focus_main_window(app);

            let base_dir = (!cwd.trim().is_empty()).then(|| Path::new(&cwd));
            let payload = parse_startup_args(&args, base_dir);
            if payload.files.is_empty() && payload.folder.is_none() {
                return;
            }

            if let Some(state) = app.try_state::<StartupQueueState>() {
                let ready = *state
                    .frontend_ready
                    .lock()
                    .unwrap_or_else(|e| e.into_inner());
                if !ready {
                    let mut pending = state
                        .pending
                        .lock()
                        .unwrap_or_else(|e| e.into_inner());
                    pending.push(payload);
                    return;
                }
            }

            let _ = app.emit("single-instance-open", payload);
        }))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            app.manage(watcher::WatchManager::new(app.handle().clone()));
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.set_background_color(Some(Color(0, 0, 0, 0)));
                if let Some(icon) = app.default_window_icon() {
                    let _ = window.set_icon(icon.clone());
                }
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            read_markdown_file,
            file_exists,
            resolve_local_markdown_path,
            read_local_image,
            write_markdown_file,
            create_markdown_file,
            list_folder_tree,
            get_cli_startup,
            set_window_glass,
            set_watched_files,
            set_watched_folder
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn temp_dir(label: &str) -> PathBuf {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let dir = std::env::temp_dir().join(format!("markleaf_test_{label}_{nanos}"));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn filters_markdown_extensions_only() {
        assert!(is_markdown_file(Path::new("notes.md")));
        assert!(is_markdown_file(Path::new("README.MARKDOWN")));
        assert!(is_markdown_file(Path::new("doc.txt")));
        assert!(!is_markdown_file(Path::new("image.png")));
        assert!(!is_markdown_file(Path::new("no_ext")));
    }

    #[test]
    fn reads_writes_and_prevents_overwrite_on_create() {
        let dir = temp_dir("io");
        let file = dir.join("nested").join("hello.md");
        let file_str = file.to_string_lossy().into_owned();

        create_markdown_file(file_str.clone()).unwrap();
        assert!(create_markdown_file(file_str.clone()).is_err());

        write_markdown_file(file_str.clone(), "# Hola\n".into()).unwrap();
        let read_back = read_markdown_file(file_str).unwrap();
        assert_eq!(read_back, "# Hola\n");

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn scans_folder_tree_skipping_hidden_and_empty_dirs() {
        let dir = temp_dir("tree");
        fs::create_dir_all(dir.join(".git")).unwrap();
        fs::write(dir.join(".git").join("ignored.md"), "no").unwrap();
        fs::create_dir_all(dir.join("empty_images")).unwrap();
        fs::write(dir.join("empty_images").join("pic.png"), "no").unwrap();
        fs::create_dir_all(dir.join("docs")).unwrap();
        fs::write(dir.join("docs").join("guide.md"), "# Guide").unwrap();
        fs::write(dir.join("root.md"), "# Root").unwrap();

        let tree = list_folder_tree(dir.to_string_lossy().into_owned()).unwrap();
        assert_eq!(tree.len(), 2);
        assert!(tree[0].is_dir);
        assert_eq!(tree[0].name, "docs");
        assert_eq!(tree[0].children.len(), 1);
        assert_eq!(tree[0].children[0].name, "guide.md");
        assert!(!tree[1].is_dir);
        assert_eq!(tree[1].name, "root.md");

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn resolves_and_reads_relative_and_file_uri_images() {
        let dir = temp_dir("images");
        let docs_dir = dir.join("docs");
        let assets_dir = dir.join("assets");
        fs::create_dir_all(&docs_dir).unwrap();
        fs::create_dir_all(&assets_dir).unwrap();

        let md_path = docs_dir.join("nota.md");
        fs::write(&md_path, "# Nota\n").unwrap();

        let png_bytes = vec![0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A];
        let rel_img = docs_dir.join("mi foto.png");
        let parent_img = assets_dir.join("logo.svg");
        fs::write(&rel_img, &png_bytes).unwrap();
        fs::write(&parent_img, b"<svg></svg>").unwrap();

        let base_str = md_path.to_string_lossy().into_owned();
        let read_rel = read_local_image_bytes("./mi%20foto.png", Some(&base_str)).unwrap();
        assert_eq!(read_rel, png_bytes);

        let read_parent = read_local_image_bytes("../assets/logo.svg?v=1#top", Some(&base_str)).unwrap();
        assert_eq!(read_parent, b"<svg></svg>");

        let file_uri = format!("file://{}", parent_img.to_string_lossy());
        let read_uri = read_local_image_bytes(&file_uri, None).unwrap();
        assert_eq!(read_uri, b"<svg></svg>");

        assert!(read_local_image_bytes("https://example.com/a.png", Some(&base_str)).is_err());
        assert!(read_local_image_bytes(&base_str, Some(&base_str)).is_err());

        let sibling_md = docs_dir.join("guia.md");
        fs::write(&sibling_md, "# Guia\n").unwrap();
        let resolved_md = resolve_local_markdown_target("./guia.md", Some(&base_str)).unwrap();
        assert_eq!(PathBuf::from(resolved_md), fs::canonicalize(&sibling_md).unwrap());
        assert!(resolve_local_markdown_target("./mi%20foto.png", Some(&base_str)).is_err());

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn parses_startup_args_with_file_uris_relative_cwd_and_folders() {
        let dir = temp_dir("startup_args");
        let docs_dir = dir.join("docs");
        fs::create_dir_all(&docs_dir).unwrap();

        let rel_md = dir.join("nota con espacio.md");
        let sub_md = docs_dir.join("sub.md");
        fs::write(&rel_md, "# Rel\n").unwrap();
        fs::write(&sub_md, "# Sub\n").unwrap();

        let args = vec![
            "markleaf".to_string(),
            "--existing-flag-ignored".to_string(),
            "./nota con espacio.md".to_string(),
            format!("file://{}", sub_md.to_string_lossy().replace(' ', "%20")),
            "./nota con espacio.md".to_string(),
            docs_dir.to_string_lossy().into_owned(),
            dir.join("missing.md").to_string_lossy().into_owned(),
        ];

        let parsed = parse_startup_args(&args, Some(&dir));
        assert_eq!(
            parsed.files,
            vec![
                fs::canonicalize(&rel_md).unwrap().to_string_lossy().into_owned(),
                fs::canonicalize(&sub_md).unwrap().to_string_lossy().into_owned(),
            ]
        );
        assert_eq!(
            parsed.folder,
            Some(fs::canonicalize(&docs_dir).unwrap().to_string_lossy().into_owned())
        );

        let _ = fs::remove_dir_all(&dir);
    }
}

