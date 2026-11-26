use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use tauri::{window::Color, Manager};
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

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CliStartup {
    files: Vec<String>,
    folder: Option<String>,
}

const SKIP_DIRS: &[&str] = &[".git", "node_modules", "target", "dist", ".next", ".venv"];
const MAX_TREE_DEPTH: usize = 6;

fn is_markdown_file(path: &Path) -> bool {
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

#[tauri::command]
fn get_cli_startup() -> CliStartup {
    let mut files = Vec::new();
    let mut folder = None;

    for arg in std::env::args().skip(1) {
        let p = PathBuf::from(&arg);
        if p.is_file() {
            if let Ok(canon) = p.canonicalize() {
                files.push(canon.to_string_lossy().into_owned());
            } else {
                files.push(arg);
            }
        } else if p.is_dir() && folder.is_none() {
            if let Ok(canon) = p.canonicalize() {
                folder = Some(canon.to_string_lossy().into_owned());
            } else {
                folder = Some(arg);
            }
        }
    }

    CliStartup { files, folder }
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
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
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
            write_markdown_file,
            create_markdown_file,
            list_folder_tree,
            get_cli_startup,
            set_window_glass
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
}

