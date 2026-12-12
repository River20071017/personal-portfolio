# 杨子江 · 个人主页

线上地址：**https://river20071017.github.io/personal-portfolio/**

用 GitHub Pages 直接托管，纯静态：没有构建、没有框架，改了文件推上去就是最新版。

## 目录

| 路径 | 作用 |
|---|---|
| `index.html` | 主页面（入场幕布 / Hero / 兴趣爱好 / 项目 / 数字分身 / 联系我） |
| `projects.html` / `feedback.html` | 项目页、反馈页 |
| `style.css` / `app.js` | 主样式与交互（幕布、滚动动画、音乐播放器、反馈弹窗） |
| `twin.css` / `twin.js` | 数字分身对话面板（挂在首页 `#digital-twin` 区块） |
| `supabase/functions/twin-chat/index.ts` | 分身后端（Supabase Edge Function，接 DeepSeek） |
| `docs/profile.md` | 数字分身的个人资料（人格来源） |
| `docs/twin-deploy.md` | 部署与同步的操作手册 |
| `scripts/` | 部署、资料同步、生成资料编辑器的本地脚本 |

## 数字分身怎么工作

浏览器 → `twin-chat`（Edge Function）→ DeepSeek。
人格 = 代码里的提示词骨架 + `docs/profile.md` 镜像到 Supabase 的 `twin_profile` 表。
改资料不用重新部署：打开 `profile-editor.html`，改完点「保存到线上」即刻生效。

## 改完怎么发布

```bash
git add -A
git commit -m "feat: ..."
git push origin master
```

推送后 GitHub Pages 会自动重新构建，大约一分钟生效。

## 本地密钥

`scripts/.sbpat`（Supabase PAT）和 `docs/twin-admin-key.txt`（资料更新口令）只在本地，已在 `.gitignore` 里，不会上传。
