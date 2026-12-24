import type { SiteContent } from '@keep-suite/site/theme'

export const en: SiteContent = {
  hero: {
    title: 'Find your own rhythm.',
    tagline: 'A journal about your body',
    lead: 'Steps, sleep, heart rate, the routes you ran and a line you jotted down. KeepPace gathers your tracker’s loose numbers into one quiet desktop app, so you see the rhythm of a whole year and not just today’s steps.',
    release: 'A new look, and a place to note how you feel',
    shot: 'today',
    alt: 'KeepPace Today page with daily steps, a year-long heatmap, sleep, resting heart rate and HRV',
  },
  facts: [
    { value: '365 days', label: 'of steps, readable in a single picture' },
    { value: '3', label: 'kinds of poster: a route, a period, a whole year' },
    { value: 'Read-only', label: 'access to Google Health, revocable at any time' },
    { value: '0', label: 'servers of our own; records stay on your computer' },
  ],
  shift: {
    title: 'Your tracker records plenty. It rarely tells the story.',
    rows: [
      { before: 'You glance at today’s steps and forget them', after: 'A whole year in one picture, lazy weeks included' },
      { before: 'Seven hours of sleep: good or bad?', after: 'Compared with your own recent nights, not with a textbook' },
      { before: 'Two days without the tracker break the curve and drag the average down', after: 'Missing days are bridged with a dashed line and left out of the statistics' },
      { before: 'After a run, all that’s left is a distance', after: 'The whole route is there; drag back to kilometre five and see your pace and pulse' },
    ],
  },
  features: {
    title: 'Open it and recognise yourself',
    lead: 'No leaderboard and no nagging. It lays out what happened, clearly.',
    items: [
      {
        id: 'route',
        eyebrow: 'Workouts and routes',
        title: 'Run it again, on the map',
        text: 'Every route can be replayed. Drag the timeline to see how high your heart rate went on the climb, or whether the last kilometre slowed down. Prefer not to show the place? Switch to the bare track.',
        points: ['Running, walking, cycling, swimming and strength, sorted', 'Pace, heart rate, elevation and distance along the way', 'Weekly active minutes against your goal'],
        shot: 'route',
        alt: 'Route replay of a lakeside run with a timeline, pace, heart rate and distance',
      },
      {
        id: 'sleep',
        eyebrow: 'Sleep and recovery',
        title: 'How well did you recover?',
        text: 'Deep, light, REM and awake time laid out through the night, with skin temperature, breathing rate, blood oxygen and HRV beside your own normal. Naps are kept separate.',
        points: ['Main sleep and naps counted apart', 'Overnight signals against your personal baseline', 'Tag the night: late, coffee, travelling'],
        shot: 'sleep',
        alt: 'Sleep page with main sleep, resting heart rate, HRV, overnight baselines and sleep stages',
      },
      {
        id: 'trends',
        eyebrow: 'Body and trends',
        title: 'Change shows over time',
        text: 'Weight, resting heart rate, sleep and steps on the same timeline. What differs between this month and last is put into one plain sentence.',
        points: ['7, 30 or 90 days, or any range', 'Weight, BMI and milestones', 'Days without a record are never counted as zero'],
        shot: 'trends',
        alt: 'Trends page with weight, a period recap and long-term curves',
      },
      {
        id: 'poster',
        eyebrow: 'Journal posters',
        title: 'A good run deserves a cover',
        text: 'Routes, trends and the year in steps become paper-like posters: the track with its kilometre marks, distance, time and pace, and a line about how it felt.',
        points: ['Route, period and annual posters', 'Paper light and forest night finishes', 'Route posters draw the track only, never the map'],
        shot: 'poster',
        alt: 'A route poster with kilometre marks, 10.02 km, pace and heart rate',
        frame: 'poster',
      },
    ],
    more: [
      { icon: 'check', title: 'Note how it felt', text: 'Tap a tag, write a line. Later you’ll know why that week went so well.' },
      { icon: 'chart', title: 'The 24 hours of a day', text: 'Steps and heart rate by the hour, with the long sitting stretches in plain view.' },
      { icon: 'watch', title: 'Works with Fitbit and Google Health', text: 'Authorise once, then press Sync. It reads and never writes back.' },
      { icon: 'eyeOff', title: 'Hide the numbers', text: 'Someone beside you? One click masks weight and heart rate.' },
      { icon: 'cloud', title: 'Pick up on another device', text: 'Sync through your own Tencent Cloud bucket, encrypted before it leaves the computer.' },
      { icon: 'download', title: 'Updates itself', text: 'It checks the signature, replaces itself in place and leaves your records alone.' },
    ],
  },
  news: {
    title: 'Recently improved',
    lead: 'When something looks wrong in my own data, the next version fixes it.',
    items: [
      { version: 'v0.6.0', title: 'The shared suite shell', text: 'Sidebar, page covers and type now match KeepWise and KeepFlow, with quick entry in the sidebar for noting how you feel from any page.' },
      { version: 'v0.5.2', title: 'Gaps no longer skew the average', text: 'Missing days are bridged with a dashed line and left out of the statistics. Annual sleep only counts real records.' },
      { version: 'v0.5.0', title: 'Paper look and route posters', text: 'A calmer paper interface and redesigned posters for routes, trends and the year in steps.' },
    ],
  },
  story: {
    title: 'My story',
    quote: 'My tracker recorded every day, yet I couldn’t say how the year had gone. So I wrote KeepPace.',
    more: 'Read the whole story',
    moments: [
      { date: '27 November', title: 'Routes from day one', text: 'It was called “personal health” then. The first version already synced the tracker and opened running tracks.' },
      { date: '1 December', title: 'Rewritten, with nothing left out', text: 'Moving to the suite’s interface lost routes, swim laps and the 24-hour view for a while. I brought them all back the same day.' },
      { date: '4 December', title: 'Not worn is not the same as not walked', text: 'A few missing days broke the curve and bent the average. Since then, missing means missing, never zero.' },
    ],
  },
  privacy: {
    title: 'Your body’s data is yours',
    lead: 'Health records are more private than bank statements. KeepPace has no server and no sign-up.',
    items: [
      { icon: 'folder', title: 'Records stay local', text: 'Sleep, heart rate, weight and routes go into a SQLite file on your computer that you can back up or move.' },
      { icon: 'map', title: 'The map never sees your route', text: 'Tiles are only a background; the track is drawn on your computer. Google authorisation stays there too.' },
      { icon: 'lock', title: 'Encrypted, then uploaded', text: 'With sync on, the cloud only ever holds ciphertext. The key stays on your devices.' },
    ],
    more: 'How sync and privacy work',
    href: '/docs/sync-and-privacy',
  },
  download: { title: 'Start with tonight’s sleep', lead: 'Download one file, open it and connect Google Health. Once it has synced, you have your first page.' },
}
