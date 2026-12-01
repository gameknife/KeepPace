use anyhow::{ensure, Result};
use base64::{engine::general_purpose::STANDARD, Engine};
use std::{fs, io::Write, path::PathBuf};
use tauri::{AppHandle, Manager};

fn folder(app: &AppHandle) -> Result<PathBuf> {
    #[cfg(desktop)]
    let root = app.state::<crate::store::Store>().root.clone();
    #[cfg(mobile)]
    let root = app.path().document_dir()?;
    Ok(root.join("分享图片"))
}

fn write_png(app: &AppHandle, name: &str, image: &str) -> Result<PathBuf> {
    let stem = name
        .strip_suffix(".png")
        .ok_or_else(|| anyhow::anyhow!("无效的图片名称"))?;
    ensure!(
        (stem.starts_with("KeepPace-") || stem.starts_with("PersonalHealth-"))
            && name.len() <= 150
            && stem.chars().all(|c| c.is_alphanumeric() || c == '-'),
        "无效的图片名称"
    );
    let bytes = STANDARD.decode(image)?;
    ensure!(bytes.starts_with(b"\x89PNG\r\n\x1a\n"), "无效的 PNG 图片");
    let dir = folder(app)?;
    fs::create_dir_all(&dir)?;
    let mut tmp = tempfile::NamedTempFile::new_in(&dir)?;
    tmp.write_all(&bytes)?;
    for n in 1.. {
        let path = if n == 1 {
            dir.join(name)
        } else {
            dir.join(format!("{stem} ({n}).png"))
        };
        match tmp.persist_noclobber(&path) {
            Ok(_) => return Ok(path),
            Err(e) if e.error.kind() == std::io::ErrorKind::AlreadyExists => tmp = e.file,
            Err(e) => return Err(e.error.into()),
        }
    }
    unreachable!()
}

#[tauri::command]
pub async fn save_share_image(
    app: AppHandle,
    name: String,
    image: String,
) -> Result<(PathBuf, bool), String> {
    write_png(&app, &name, &image)
        .map(|path| (path, cfg!(desktop)))
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn open_share_folder(app: AppHandle) -> Result<(), String> {
    #[cfg(desktop)]
    return open::that_detached(folder(&app).map_err(|e| e.to_string())?)
        .map_err(|e| e.to_string());
    #[cfg(mobile)]
    {
        let _ = app;
        Err("请在文件应用中查看图片。".into())
    }
}
