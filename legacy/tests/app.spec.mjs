import { test, expect } from '@playwright/test';
const emptyTile = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aTHsAAAAASUVORK5CYII=', 'base64');
test.beforeEach(async ({ page }) => {
  await page.route('https://tile.openstreetmap.org/**', route => route.fulfill({ status: 200, contentType: 'image/png', body: emptyTile }));
});

test('4-view life assistant renders real data, strips boilerplate, and updates on date selection', async ({ page }) => {
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await expect(page.locator('.sidebar .nav-item[data-view]')).toHaveCount(4);
  await expect(page.locator('main')).not.toContainText(/YOUR HEALTH|按新加坡时间整理|不作健康诊断|留空代表没有数据/);
  await expect(page.getByRole('button', { name: '查看步数趋势' })).toContainText('10,000');
  await page.locator('[data-date="2026-10-29"]').click();
  await expect(page.getByRole('button', { name: '查看步数趋势' })).toContainText('7,000');
  await page.locator('[data-view="sleep"]').click();
  await expect(page.getByRole('heading', { name: '睡眠与恢复' })).toBeVisible();
  await expect(page.locator('.sleep-chart svg')).toBeVisible();
  await page.locator('[data-view="body"]').click();
  await expect(page.getByRole('heading', { name: '身体与趋势' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '阶段里程碑' })).toBeVisible();
  await page.getByRole('button', { name: '30 天', exact: true }).click();
  await expect(page.locator('.chart-summary')).toContainText('7 天有记录');
  expect(errors).toEqual([]);
});

test('custom goals including optional weight goal and card visibility survive reload', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-settings]').first().click();
  await page.locator('[name="stepsGoal"]').fill('8000');
  await page.locator('[name="weightGoal"]').fill('65.5');
  await page.locator('[name="metrics"][value="hrv"]').uncheck();
  await page.locator('[name="mapTone"][value="minimal"]').check({ force: true });
  await page.getByRole('button', { name: '保存设置' }).click();
  await expect(page.getByRole('button', { name: '查看步数趋势' })).toContainText('8,000');
  await expect(page.getByRole('button', { name: '查看心率变异性趋势' })).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.metric-card')).toHaveCount(3);
  await expect(page.getByRole('button', { name: '查看步数趋势' })).toContainText('8,000');
  await page.locator('[data-view="activity"]').click();
  await page.getByRole('button', { name: '查看步行详情' }).click();
  await expect(page.locator('.route-basemap')).toHaveAttribute('data-map-tone', 'minimal');
  await page.getByRole('button', { name: '关闭锻炼详情' }).click();
  await page.locator('[data-view="body"]').click();
  await expect(page.locator('.goal-box')).toContainText('目标 65.5 kg');
});

test('inline quick check-in tags and 1-line note persist and escape HTML safely', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-quick-tag="exercise"]').click();
  await expect(page.locator('[data-quick-tag="exercise"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#quick-note-form input[name="text"]').fill('散步后感觉不错 <script>window.untrusted=true</script>');
  await page.locator('#quick-note-form button[type="submit"]').click();
  await page.locator('#open-journal').click();
  await expect(page.locator('#journal-dialog .journal-entry')).toContainText('<script>');
  expect(await page.evaluate(() => window.untrusted)).toBeUndefined();
  await page.reload();
  await expect(page.locator('[data-quick-tag="exercise"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#quick-note-form input[name="text"]')).toHaveValue('散步后感觉不错 <script>window.untrusted=true</script>');
});

test('local API does not expose credentials and rejects cross-origin writes', async ({ request }) => {
  expect((await request.get('/.private/ghealth/credentials.json')).status()).toBe(404);
  const blocked = await request.put('/api/preferences', { headers: { Origin: 'https://unrelated.example', 'X-Local-Request': '1' }, data: { stepsGoal: 8000 } });
  expect(blocked.status()).toBe(403);
  const data = await (await request.get('/api/dashboard')).text();
  expect(data).not.toContain('access_token'); expect(data).not.toContain('client_secret');
});

test('compact layout stays within the viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await page.goto('/');
  await expect(page.locator('.page-heading h1')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.locator('.sidebar [data-settings]').click();
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('manual body records show measured kg, milestones, and work in a narrow window', async ({ page }) => {
  await page.goto('/#body');
  await expect(page.getByRole('heading', { name: '体重测量记录' })).toBeVisible();
  await expect(page.locator('.body-summary')).toContainText('69.1');
  await expect(page.locator('.body-context')).toContainText('累计轻了 1.2 kg');
  await expect(page.locator('.body-records tbody tr')).toHaveCount(3);
  await expect(page.locator('.body-records')).toContainText('69.2');
  await expect(page.locator('.body-records')).toContainText('晨起测量');
  await page.setViewportSize({ width: 390, height: 844 }); await page.reload();
  await expect(page.getByRole('heading', { name: '体重测量记录' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('workout cards, filters, layout switch and details preserve metrics cleanly', async ({ page }) => {
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto('/#activity');
  await expect(page.locator('.workout-card')).toHaveCount(3);
  await expect(page.locator('.workout-cards')).toContainText('自定义训练');
  await page.getByLabel('筛选锻炼类型').selectOption('WALKING');
  await expect(page.locator('.workout-card')).toHaveCount(1);
  await page.getByRole('button', { name: '查看步行详情' }).click();
  await expect(page.getByRole('dialog')).toContainText('30分');
  await expect(page.getByRole('dialog')).toContainText('1小时');
  await expect(page.getByRole('dialog')).toContainText('2.5 km');
  await expect(page.locator('.workout-detail-metrics > div').filter({ has: page.locator('dt', { hasText: '平均配速' }) })).toContainText('12′00″ /km');
  await expect(page.getByRole('dialog')).toContainText('午间步行');
  await page.getByRole('button', { name: '关闭锻炼详情' }).click();
  await page.getByLabel('筛选锻炼类型').selectOption('BIKING');
  await page.getByRole('button', { name: '查看骑行详情' }).click();
  await expect(page.locator('#gps-route')).toHaveCount(0);
  await expect(page.getByRole('dialog')).not.toContainText('运动路线');
  await page.getByRole('button', { name: '关闭锻炼详情' }).click();
  await page.locator('[data-workout-layout="table"]').click();
  await expect(page.locator('.workout-table tbody')).toContainText('—');
  await page.locator('#workout-day-only').click();
  await expect(page.locator('.workouts-panel')).toContainText('这段时间没有这类锻炼记录');
  expect(errors).toEqual([]);
});

test('custom history retains its range, draws dense curves and exposes original readings', async ({ page }) => {
  await page.route('**/api/dashboard', async route => {
    const response = await route.fetch();
    const data = await response.json();
    const dateAt = offset => new Date(Date.UTC(2026, 10, 4 + offset)).toISOString().slice(0, 10);
    data.days = Array.from({ length: 130 }, (_, index) => ({ date: dateAt(index - 129), steps: index === 65 ? null : 6000 + (index % 3) * 1000 }));
    data.weights = Array.from({ length: 40 }, (_, index) => {
      const date = dateAt((index - 39) * 3);
      return { id: `weight-${index}`, date, at: date + 'T01:00:00Z', kg: 70 + index / 10, notes: '', source: { label: '手动录入' } };
    });
    await route.fulfill({ json: data });
  });
  await page.goto('/#body');
  await page.locator('[data-range="custom"]').click();
  await page.getByLabel('最近多少天').fill('366');
  await page.getByRole('button', { name: '应用范围' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByLabel('最近多少天').fill('180');
  await page.getByRole('button', { name: '应用范围' }).click();
  await expect(page.locator('.body-records tbody tr')).toHaveCount(40);
  await expect(page.locator('.body-trend .trend-line')).toHaveAttribute('d', / C/);
  await expect(page.locator('.body-trend [data-chart-date]:not([r="0"])')).toHaveCount(0);
  await expect(page.locator('.trend-reading').first()).toBeHidden();
  const chart = page.getByRole('slider', { name: '体重趋势图' });
  await chart.press('End');
  await expect(page.locator('.body-trend .trend-reading')).toContainText('73.9 kg');
  await chart.press('ArrowLeft');
  await expect(page.locator('.body-trend .trend-reading')).toContainText('73.8 kg');
  await page.reload();
  await expect(page.locator('[data-range="custom"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-range="custom"]')).toHaveText('自定义 · 180 天');
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.route('**/api/sync', route => route.fulfill({ status: 202, json: { running: true, kind: 'fetch', days: 180 } }));
  const syncRequest = page.waitForRequest(request => request.url().endsWith('/api/sync') && request.method() === 'POST');
  await page.locator('#sync-button').click();
  expect((await syncRequest).postDataJSON()).toEqual({ days: 180 });
  await expect(page.locator('#sync-message')).toContainText('最近 180 天');

  await page.getByRole('button', { name: '90 天', exact: true }).click();
  await expect(page.locator('.body-trends-row .trend-smoothing')).toHaveText('7 日均线');
  await expect(page.locator('.body-trends-row .trend-line')).toHaveCount(2);
  await expect(page.locator('.body-trends-row [data-chart-date]:not([r="0"])')).toHaveCount(0);
});

test('GPS preview auto-loads cached routes, updates readouts, and opens route share poster', async ({ page }) => {
  const external = []; page.on('request', request => { if (!request.url().startsWith('http://127.0.0.1:4318/')) external.push(request.url()); });
  await page.goto('/#activity');
  await page.getByRole('button', { name: '查看步行详情' }).click();
  await expect(page.getByRole('region', { name: 'OpenStreetMap 运动轨迹地图' })).toBeVisible();
  await expect(page.locator('.route-basemap')).toHaveAttribute('data-map-tone', 'sage');
  await expect(page.locator('.map-tone-toggle')).toHaveCount(0);
  await expect(page.locator('.leaflet-tile-loaded').first()).toBeVisible();
  await expect(page.locator('.leaflet-control-attribution').getByRole('link', { name: 'OpenStreetMap' })).toBeVisible();
  await expect(page.locator('.gps-point-readout')).toContainText('11′07″ /km');
  await expect(page.locator('.gps-map-status')).toBeHidden();
  await expect(page.getByRole('dialog')).not.toContainText(/WGS84|原始 GPS|缓存|TCX|个定位点|JSON/);
  await page.locator('#gps-point-slider').fill('0');
  await expect(page.locator('.gps-point-readout')).toContainText('12:00:00');
  await expect(page.locator('.gps-point-readout')).toContainText('100');
  await expect(page.locator('.gps-point-readout > div').filter({ has: page.locator('span', { hasText: '当时配速' }) }).locator('strong')).toHaveText('—');
  await page.locator('#gps-point-slider').fill('1');
  await expect(page.locator('.gps-point-readout')).toContainText('11′07″ /km');
  await expect(page.locator('.gps-point-readout')).toContainText('12:00:10');
  await page.getByRole('button', { name: '纯轨迹', exact: true }).click();
  await expect(page.locator('.gps-map > svg')).toBeVisible();
  await page.getByRole('button', { name: '地图', exact: true }).click();
  await expect(page.locator('.route-basemap')).toBeVisible();
  await page.getByRole('button', { name: '分享路线' }).click();
  const routeDialog = page.locator('#route-share-dialog');
  await expect(routeDialog).toBeVisible();
  await expect(routeDialog.getByRole('img')).toHaveAccessibleName(/步行路线手记.*2\.5 km/);
  await routeDialog.locator('[data-close]').click();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(external.length).toBeGreaterThan(0);
  expect(external.every(url => /^https:\/\/tile\.openstreetmap\.org\/\d+\/\d+\/\d+\.png$/.test(url))).toBe(true);
});

test('GPS permission errors retain workout summaries and offer the specific authorization action', async ({ page }) => {
  await page.route('**/api/workouts/*/route', route => route.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ error: '读取运动 GPS 需要额外的位置只读授权。', code: 'GPS_SCOPE_REQUIRED' }) }));
  await page.goto('/#activity');
  await page.getByRole('button', { name: '查看步行详情' }).click();
  await expect(page.getByRole('button', { name: '授权读取运动 GPS' })).toBeVisible();
  await expect(page.getByRole('dialog')).toContainText('2.5 km');
  await expect(page.getByRole('dialog')).toContainText('午间步行');
});

test('unavailable map tiles fall back to the pure route without losing GPS readouts', async ({ page }) => {
  await page.route('https://tile.openstreetmap.org/**', route => route.abort());
  await page.goto('/#activity');
  await page.getByRole('button', { name: '查看步行详情' }).click();
  await expect(page.locator('.gps-map-status')).toContainText('底图暂未加载');
  await expect(page.locator('.gps-map > svg')).toBeVisible();
  await expect(page.locator('.gps-point-readout')).toContainText('128');
  await expect(page.getByRole('button', { name: '重试底图' })).toBeVisible();
});

test('share previews the selected period and downloads its actual PNG on a narrow screen', async ({ page }) => {
  await page.addInitScript(() => { window.showSaveFilePicker = undefined; });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#body');
  await page.getByRole('button', { name: '分享手记' }).click();
  const dialog = page.getByRole('dialog', { name: '分享阶段手记' });
  const metric = dialog.getByLabel('指标');
  const image = dialog.getByRole('img');
  const save = dialog.getByRole('button', { name: '保存 PNG 图片' });
  await expect(metric).toHaveValue('weight');
  await expect(image).toHaveAccessibleName(/最近一次测量 69\.1 kg/);
  await dialog.getByLabel('开始日期').fill('2026-10-29');
  await expect(image).toHaveAccessibleName(/共 2 天记录/);
  // Two isolated weigh-ins span the week. Inspect the actual green ink in the middle of the PNG.
  const gap = await image.evaluate(canvas => {
    const { data } = canvas.getContext('2d').getImageData(390, 908, 400, 198);
    const columns = Array.from({ length: 400 }, (_, x) => {
      for (let y = 0; y < 198; y++) {
        const i = 4 * (y * 400 + x);
        if (data[i + 1] - data[i] > 35) return true;
      }
      return false;
    });
    return { ink: columns.filter(Boolean).length, transitions: columns.filter((v, i) => i && v !== columns[i - 1]).length };
  });
  expect(gap.ink).toBeGreaterThan(120);
  expect(gap.transitions).toBeGreaterThan(20);
  await metric.selectOption('steps');
  await dialog.getByLabel('开始日期').fill('2026-10-29');
  await expect(image).toHaveAccessibleName(/累计步数 59,500 步，共 7 天记录/);
  await expect(image).toHaveAccessibleName(/有 \d+ 天，走到了 [\d,]+ 步/);
  const withoutNote = await image.evaluate(canvas => canvas.toDataURL());
  await dialog.getByLabel('写一句感想').fill('把午休留给散步。');
  expect(await image.evaluate(canvas => canvas.toDataURL())).not.toBe(withoutNote);
  await metric.selectOption('walking');
  await expect(image).toHaveAccessibleName(/累计步行距离 2\.5 km，共 1 天记录/);
  const preview = await image.evaluate(canvas => canvas.toDataURL('image/png').split(',')[1]);
  const downloadReady = page.waitForEvent('download');
  await save.click();
  const download = await downloadReady;
  expect(download.suggestedFilename()).toBe('PersonalHealth-步行距离-2026-10-29-2026-11-04.png');
  const chunks = [];
  for await (const chunk of await download.createReadStream()) chunks.push(chunk);
  const png = Buffer.concat(chunks);
  expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, 1350]);
  expect(png.toString('base64')).toBe(preview);
  await expect(dialog.locator('[data-location]')).toContainText('浏览器的下载记录');
  await dialog.getByLabel('结束日期').fill('2026-11-03');
  await expect(save).toBeDisabled();
  await expect(dialog.getByRole('status')).toHaveText('这段时间没有步行距离记录。');
  await dialog.getByLabel('开始日期').fill('2026-11-05');
  await expect(dialog.getByRole('status')).toHaveText('请选择有效的起止日期。');
  await expect(image).toHaveCount(0);
  expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
});

test('browser save picker confirms only a completed write and handles cancellation', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '分享手记' }).click();
  const dialog = page.getByRole('dialog', { name: '分享阶段手记' });
  const save = dialog.getByRole('button', { name: '保存 PNG 图片' });
  await page.evaluate(() => {
    window.showSaveFilePicker = async () => { throw new DOMException('cancel', 'AbortError'); };
  });
  await save.click();
  await expect(dialog.locator('[data-location]')).toHaveText('已取消保存。');
  await page.evaluate(() => {
    window.showSaveFilePicker = async () => ({
      name: '我的散步记录.png',
      createWritable: async () => ({
        write: async blob => { window.pngBytes = Array.from(new Uint8Array(await blob.slice(0, 8).arrayBuffer())); },
        close: async () => { window.pngClosed = true; },
      }),
    });
  });
  await save.click();
  await expect(dialog.locator('[data-location]')).toContainText('已保存到刚选择的文件夹，文件名为 我的散步记录.png');
  expect(await page.evaluate(() => [window.pngBytes, window.pngClosed])).toEqual([[137, 80, 78, 71, 13, 10, 26, 10], true]);
});

test('annual heatmap lives at top of Today tab, drives date selection, stays absent on other tabs, and exports a 1600x1000 PNG poster', async ({ page }) => {
  await page.addInitScript(() => { window.showSaveFilePicker = undefined; });
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');

  const panel = page.locator('.heatmap-panel');
  await expect(panel).toBeVisible();
  await expect(page.locator('main > section').first()).toHaveClass(/heatmap-panel/);
  await expect(panel.locator('[data-heatmap-date]')).toHaveCount(365);

  const cell = panel.locator('[data-heatmap-date="2026-10-29"]');
  await cell.hover();
  await expect(panel.locator('.heatmap-reading')).toContainText('2026-10-29');
  await expect(panel.locator('.heatmap-reading')).toContainText('7,000 步');
  await cell.click();
  await expect(page.getByRole('button', { name: '查看步数趋势' })).toContainText('7,000');
  await expect(panel.locator('#latest-day')).toBeVisible();
  await panel.locator('#latest-day').click();
  await expect(page.getByRole('button', { name: '查看步数趋势' })).toContainText('10,000');

  await panel.locator('[data-heatmap-metric="distance"]').click();
  await expect(panel.locator('.heatmap-reading')).toContainText('2.5 km');
  await panel.locator('[data-heatmap-metric="calories"]').click();
  await expect(panel.locator('.heatmap-reading')).toContainText('199 kcal');
  await panel.locator('[data-heatmap-metric="sleep"]').click();
  await expect(panel.locator('.heatmap-reading')).toContainText('6小时30分');

  await panel.locator('[data-heatmap-scope]').selectOption('2026');
  await expect(panel.locator('[data-heatmap-date="2026-01-01"]')).toHaveCount(1);
  await expect(panel.locator('[data-heatmap-date="2026-12-31"]')).toHaveCount(1);

  await panel.locator('[data-share-heatmap]').click();
  const dialog = page.getByRole('dialog', { name: '分享年度热力图' });
  await expect(dialog).toBeVisible();
  const image = dialog.getByRole('img');
  await expect(image).toHaveAccessibleName(/2026 年睡眠时长年度热力图.*共 7 天记录/);

  await dialog.getByLabel('指标').selectOption('steps');
  await expect(image).toHaveAccessibleName(/2026 年步数年度热力图.*59,500 步/);
  const beforeCaption = await image.evaluate(canvas => canvas.toDataURL());
  await dialog.getByLabel('写一句感想').fill('把坚持写进每一天');
  expect(await image.evaluate(canvas => canvas.toDataURL())).not.toBe(beforeCaption);

  const downloadReady = page.waitForEvent('download');
  await dialog.getByRole('button', { name: '保存 PNG 图片' }).click();
  const download = await downloadReady;
  expect(download.suggestedFilename()).toBe('PersonalHealth-年度热力图-步数-2026.png');
  const chunks = [];
  for await (const chunk of await download.createReadStream()) chunks.push(chunk);
  const png = Buffer.concat(chunks);
  expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1600, 1000]);

  await dialog.locator('[data-close]').click();

  for (const view of ['activity', 'sleep', 'body']) {
    await page.locator(`[data-view="${view}"]`).click();
    await expect(page.locator('.heatmap-panel')).toHaveCount(0);
  }
  await page.locator('[data-view="overview"]').click();
  await expect(page.locator('.heatmap-panel')).toHaveCount(1);

  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test('transparent desktop titlebar adapts to Windows, macOS, and stays hidden in browser', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#titlebar')).toBeHidden();

  await page.addInitScript(() => { window.__PH_PLATFORM__ = 'windows'; });
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-desktop-os', 'windows');
  await expect(page.locator('#titlebar')).toBeVisible();
  await expect(page.locator('#titlebar [data-tauri-drag-region]')).toBeVisible();
  await expect(page.locator('#titlebar .titlebar-btn')).toHaveCount(3);
  const winClearance = await page.evaluate(() => {
    const bar = document.querySelector('#titlebar').getBoundingClientRect();
    const actions = document.querySelector('.heading-actions').getBoundingClientRect();
    const brand = document.querySelector('.brand').getBoundingClientRect();
    return { barBottom: bar.bottom, actionsTop: actions.top, brandTop: brand.top };
  });
  expect(winClearance.actionsTop).toBeGreaterThanOrEqual(winClearance.barBottom);
  expect(winClearance.brandTop).toBeGreaterThanOrEqual(winClearance.barBottom);

  const macPage = await page.context().newPage();
  await macPage.route('https://tile.openstreetmap.org/**', route => route.fulfill({ status: 200, contentType: 'image/png', body: emptyTile }));
  await macPage.addInitScript(() => { window.__PH_PLATFORM__ = 'macos'; });
  await macPage.goto('/');
  await expect(macPage.locator('html')).toHaveAttribute('data-desktop-os', 'macos');
  await expect(macPage.locator('#titlebar')).toBeVisible();
  await expect(macPage.locator('#titlebar [data-tauri-drag-region]')).toBeVisible();
  await expect(macPage.locator('#titlebar .titlebar-btn')).toHaveCount(0);
  const macClearance = await macPage.evaluate(() => {
    const bar = document.querySelector('#titlebar').getBoundingClientRect();
    const brand = document.querySelector('.brand').getBoundingClientRect();
    return { barBottom: bar.bottom, brandTop: brand.top };
  });
  expect(macClearance.brandTop).toBeGreaterThanOrEqual(macClearance.barBottom + 10);
  await macPage.close();
});
