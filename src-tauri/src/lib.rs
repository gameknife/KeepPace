mod google;
mod share;
mod store;
mod sync;

use google::Google;
use keep_tauri_core::window::{build_suite_main_window, SuiteWindowOptions};
use serde_json::{json, Value};
use store::Store;
use sync::KeepPaceSyncState;
use tauri::{AppHandle, Manager};

#[tauri::command]
async fn storage(
    state: tauri::State<'_, Store>,
    action: String,
    data: Value,
) -> Result<Value, String> {
    state
        .handle(&action, data)
        .map_err(|e| format!("无法处理本地数据：{e}"))
}

#[tauri::command]
async fn google_read(
    app: AppHandle,
    resource: String,
    query: Vec<(String, String)>,
    body: Option<Value>,
) -> Result<String, Value> {
    tauri::async_runtime::spawn_blocking(move || {
        app.state::<Google>()
            .read(&resource, &query, body)
            .map_err(|e| {
                let status = e
                    .downcast_ref::<reqwest::Error>()
                    .and_then(|r| r.status())
                    .map(|s| s.as_u16());
                let message = match status {
                    Some(401) => "Google 授权已失效，请重新连接。".into(),
                    Some(403) => "Google 拒绝了访问，请检查账号与只读权限。".into(),
                    Some(n) => format!("Google Health 请求失败（{n}）。"),
                    None => e.to_string(),
                };
                json!({"message":message,"status":status})
            })
    })
    .await
    .map_err(|_| json!({"message":"读取 Google Health 失败。"}))?
}

#[tauri::command]
async fn connect(app: AppHandle, gps: bool) -> Result<(), String> {
    #[cfg(desktop)]
    return tauri::async_runtime::spawn_blocking(move || {
        let result = app.state::<Google>().login(gps).map_err(|e| e.to_string());
        if let Some(window) = app.get_webview_window("main") {
            let _ = window.set_focus();
        }
        result
    })
    .await
    .map_err(|e| e.to_string())?;
    #[cfg(mobile)]
    {
        let _ = (app, gps);
        Err("移动端通过 COS 云同步接收主力电脑的 Fitbit 数据，无需配置 Google 授权。".into())
    }
}

#[tauri::command]
fn win_start_drag(window: tauri::WebviewWindow) -> Result<(), String> {
    window.start_dragging().map_err(|e| e.to_string())
}

#[tauri::command]
fn win_minimize(window: tauri::WebviewWindow) -> Result<(), String> {
    window.minimize().map_err(|e| e.to_string())
}

#[tauri::command]
fn win_toggle_maximize(window: tauri::WebviewWindow) -> Result<bool, String> {
    let maximized = window.is_maximized().map_err(|e| e.to_string())?;
    if maximized {
        window.unmaximize().map_err(|e| e.to_string())?;
        Ok(false)
    } else {
        window.maximize().map_err(|e| e.to_string())?;
        Ok(true)
    }
}

#[tauri::command]
fn win_close(window: tauri::WebviewWindow) -> Result<(), String> {
    window.close().map_err(|e| e.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            keep_tauri_core::updater::init(app, "gameknife/KeepPace");
            #[cfg(desktop)]
            let root = keep_tauri_core::portable::resolve_executable_anchor_dir()
                .ok_or_else(|| anyhow::anyhow!("executable has no parent directory"))?;
            #[cfg(mobile)]
            let root = app.path().app_data_dir()?;

            app.manage(Store::open(root.clone())?);
            app.manage(Google::new(root.join(".private/ghealth"))?);
            app.manage(KeepPaceSyncState {
                sync_dir: root.join(".private/keeppace-sync"),
            });

            build_suite_main_window(
                app,
                SuiteWindowOptions {
                    title: Some("知律 KeepPace".to_string()),
                    webview_root: Some(root),
                    extra_init_script: None,
                },
            )?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            keep_tauri_core::updater::keep_update_check,
            keep_tauri_core::updater::keep_update_install,
            keep_tauri_core::updater::keep_update_open_notes,
            storage,
            google_read,
            connect,
            share::save_share_image,
            share::open_share_folder,
            win_start_drag,
            win_minimize,
            win_toggle_maximize,
            win_close,
            sync::sync_setup_create,
            sync::sync_share_code_generate,
            sync::sync_share_code_parse,
            sync::sync_setup_link,
            sync::sync_test_connection,
            sync::sync_status,
            sync::sync_poll_remote_update,
            sync::sync_reconcile,
            sync::sync_resolve_conflict,
            sync::sync_set_auto_policy
        ])
        .run(tauri::generate_context!())
        .expect("KeepPace startup failed");
}
