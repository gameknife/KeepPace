mod google;
mod share;
mod store;

use google::Google;
use serde_json::{json, Value};
use store::Store;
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
        Err("此版本尚未配置移动端 Google 授权。".into())
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            #[cfg(desktop)]
            let root = std::env::current_exe()?.parent().unwrap().to_owned();
            #[cfg(mobile)]
            let root = app.path().app_data_dir()?;
            app.manage(Store::open(root.clone())?);
            app.manage(Google::new(root.join(".private/ghealth"))?);
            let window =
                tauri::WebviewWindowBuilder::from_config(app, &app.config().app.windows[0])?;
            #[cfg(windows)]
            let window = window
                .data_directory(root.join(".private/webview"))
                .decorations(false)
                .initialization_script("window.__PH_PLATFORM__ = 'windows';");
            #[cfg(target_os = "macos")]
            let window = window
                .title_bar_style(tauri::TitleBarStyle::Overlay)
                .hidden_title(true)
                .initialization_script("window.__PH_PLATFORM__ = 'macos';");
            window.build()?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            storage,
            google_read,
            connect,
            share::save_share_image,
            share::open_share_folder
        ])
        .run(tauri::generate_context!())
        .expect("PersonalHealth startup failed");
}
