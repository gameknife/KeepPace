import { defineConfig } from 'vitepress'

const base = process.env.GITHUB_PAGES ? '/KeepPace/' : '/'

export default defineConfig({
  base,
  title: '知律 · KeepPace',
  description: '守心律，循节律。把手环里的数据，变成一本安静的健康手记。',
  srcExclude: ['README.md'],
  ignoreDeadLinks: true,
  head: [
    ['link', { rel: 'icon', type: 'image/png', href: `${base}brand/appicon_keeppace.png` }],
    ['meta', { name: 'theme-color', content: '#4d8d60' }],
    ['meta', { property: 'og:type', content: 'website' }],
    ['meta', { property: 'og:title', content: '知律 · KeepPace — 把手环里的数据，变成一本安静的健康手记' }],
    ['meta', { property: 'og:description', content: '步数、睡眠、心率、跑步轨迹和随手手记，从 Fitbit / Google Health 同步，保存在你自己的设备上。' }],
    ['meta', { property: 'og:image', content: 'https://gameknife.github.io/KeepPace/screenshots/keeppace-desktop-light.png' }],
  ],

  locales: {
    root: {
      label: '简体中文',
      lang: 'zh-CN',
      themeConfig: {
        nav: [
          { text: '功能', link: '/#features' },
          { text: '隐私', link: '/#privacy' },
          { text: '下载', link: '/#download' },
          {
            text: '文档',
            items: [
              { text: '文档总览', link: '/docs/' },
              { text: '安装与构建指南', link: '/docs/getting-started' },
              { text: 'Google Health / Fitbit 授权', link: '/docs/google-health-setup' },
              { text: '本地隐私与 COS 同步', link: '/docs/sync-and-privacy' },
              { text: '技术架构与套件集成', link: '/docs/architecture' }
            ]
          }
        ],
        sidebar: {
          '/docs/': [
            {
              text: '入门与使用',
              items: [
                { text: '文档总览', link: '/docs/' },
                { text: '安装与构建指南', link: '/docs/getting-started' },
                { text: 'Google Health / Fitbit 授权', link: '/docs/google-health-setup' }
              ]
            },
            {
              text: '隐私与架构',
              items: [
                { text: '本地隐私与 COS 同步', link: '/docs/sync-and-privacy' },
                { text: '技术架构与套件集成', link: '/docs/architecture' }
              ]
            }
          ]
        },
        footer: {
          message: '知律 KeepPace · 知系 Keep Suite · MIT 开源',
          copyright: 'Copyright © 2026 gameknife / KeepPace'
        }
      }
    },
    en: {
      label: 'English',
      lang: 'en-US',
      link: '/en/',
      themeConfig: {
        nav: [
          { text: 'Features', link: '/en/#features' },
          { text: 'Privacy', link: '/en/#privacy' },
          { text: 'Download', link: '/en/#download' },
          {
            text: 'Docs',
            items: [
              { text: 'Docs Overview', link: '/en/docs/' },
              { text: 'Getting Started & Build', link: '/en/docs/getting-started' },
              { text: 'Google Health / Fitbit Setup', link: '/en/docs/google-health-setup' },
              { text: 'Privacy & COS Sync', link: '/en/docs/sync-and-privacy' },
              { text: 'Architecture & Suite Kit', link: '/en/docs/architecture' }
            ]
          }
        ],
        sidebar: {
          '/en/docs/': [
            {
              text: 'Getting Started',
              items: [
                { text: 'Overview', link: '/en/docs/' },
                { text: 'Installation & Build', link: '/en/docs/getting-started' },
                { text: 'Google Health / Fitbit Setup', link: '/en/docs/google-health-setup' }
              ]
            },
            {
              text: 'Privacy & Architecture',
              items: [
                { text: 'Privacy & COS Sync', link: '/en/docs/sync-and-privacy' },
                { text: 'Architecture & Suite Kit', link: '/en/docs/architecture' }
              ]
            }
          ]
        },
        footer: {
          message: 'KeepPace · Part of the Keep Suite · MIT License',
          copyright: 'Copyright © 2026 gameknife / KeepPace'
        }
      }
    }
  },

  themeConfig: {
    logo: {
      light: '/brand/icon_keeppace_light.png',
      dark: '/brand/icon_keeppace_dark.png',
      alt: 'KeepPace Logo'
    },
    socialLinks: [
      { icon: 'github', link: 'https://github.com/gameknife/KeepPace' }
    ]
  }
})
