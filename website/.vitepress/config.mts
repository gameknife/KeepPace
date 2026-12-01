import { defineConfig } from 'vitepress'

const base = process.env.GITHUB_PAGES ? '/KeepPace/' : '/'

export default defineConfig({
  base,
  title: '知律 · KeepPace',
  description: '守心律 · 循节律。本地优先的个人健康手记原生应用，连接 Google Health / Fitbit Air',
  srcExclude: ['README.md'],
  ignoreDeadLinks: true,
  head: [
    ['link', { rel: 'icon', type: 'image/png', href: `${base}brand/appicon_keeppace.png` }],
    ['meta', { name: 'theme-color', content: '#4d8d60' }],
    ['meta', { property: 'og:type', content: 'website' }],
    ['meta', { property: 'og:title', content: '知律 · KeepPace — 本地优先的个人健康手记原生应用' }],
    ['meta', { property: 'og:description', content: '连接 Google Health / Fitbit Air，覆盖体征简报、年度热力图、GPS 运动轨迹、睡眠恢复与端到端加密 COS 同步。' }],
    ['meta', { property: 'og:image', content: 'https://gameknife.github.io/KeepPace/screenshots/keeppace-desktop-light.png' }],
  ],

  locales: {
    root: {
      label: '简体中文',
      lang: 'zh-CN',
      themeConfig: {
        nav: [
          { text: '首页', link: '/' },
          { text: '核心能力', link: '/#features' },
          { text: '界面体验', link: '/#showcase' },
          { text: '隐私与规格', link: '/#specs' },
          { text: '快速开始', link: '/#quickstart' },
          {
            text: '文档手册',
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
          message: '基于 MIT 协议开源 · 知系 Keep Suite 产品家族成员',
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
          { text: 'Home', link: '/en/' },
          { text: 'Features', link: '/en/#features' },
          { text: 'Showcase', link: '/en/#showcase' },
          { text: 'Privacy & Specs', link: '/en/#specs' },
          { text: 'Quick Start', link: '/en/#quickstart' },
          {
            text: 'Documentation',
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
          message: 'Released under the MIT License · Part of the Keep Suite Family',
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
