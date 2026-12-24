# 旧版本地网页（PersonalHealth）

知律的前身：一个只监听本机的 Node 服务加一张网页。桌面应用（`src/` + `src-tauri/`）已经覆盖了它的功能，这里保留是为了继续读取用 `ghealth` 命令行导出的 `data/` 归档，不再增加新功能。

```powershell
npm run legacy                      # http://127.0.0.1:4317，或双击 Start PersonalHealth.cmd
npm run test:legacy                 # Playwright，使用合成数据
```

- `server/`、`scripts/`、`web/`：服务、数据拉取脚本和网页。
- 健康指标的计算与桌面版共用 `src/domain/`，建表语句共用 `src-tauri/schema.sql`。
- `.private/`、`.tools/`、`data/` 仍在仓库根目录，均不入库。
