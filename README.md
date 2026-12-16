# MiMo TTS Studio

一个在 Windows 上使用小米 MiMo API 制作配音的桌面应用。输入文稿后，可以先试听音色，再合成、播放和保存 WAV 文件。支持浅色和深色模式，以及音色试听、文字设计音色和 WAV / MP3 参考音频复刻。

目前小米的语音合成还是限时免费，免费政策以[小米官网](https://mimo.mi.com/models/zh-CN/mimo-v2.5-tts)为准！！！

## 下载与配置

从 [GitHub Releases](https://github.com/4KAForever11/MiMo-TTS-free/releases/latest) 下载 Windows x64 版本。

- **安装版**：运行文件名带 `Setup` 的 EXE，按提示安装。
- **便携版**：将文件名带 `Portable` 的 ZIP 完整解压，再打开目录里的 `MiMo TTS Studio.exe`。移动便携版时请保留整个目录。

在 [小米 MiMo 开放平台](https://platform.xiaomimimo.com/console/api-keys) 获取 API Key。打开应用顶部的「API Key 设置」，输入密钥并保存。应用会使用 Windows 安全存储将密钥加密后保存在当前 Windows 用户配置目录。也可使用环境变量 `MIMO_API_KEY` 或 `mimo_token`，或在 `MiMo TTS Studio.exe` 同目录提供 `.env` 文件。

```dotenv
mimo_token=在这里填写自己的API密钥
```

发行包不包含 API Key。合成时，应用会将待朗读文本和对应的音色参数发送给小米。使用「声音复刻」时，所选 WAV 或 MP3 样本也会发送给小米 MiMo API。参考音频 Base64 编码后不能超过 10,000,000 字节。计费和模型可用性以 [MiMo 语音合成文档](https://mimo.mi.com/docs/zh-CN/quick-start/usage-guide/audio/speech-synthesis-v2.5) 和 [语音合成接口文档](https://mimo.mi.com/docs/zh-CN/api/audio/tts-post) 为准。

## 关于与更新

打开「关于」可查看当前版本，访问 [GitHub 项目主页](https://github.com/4KAForever11/MiMo-TTS-free) 和[作者主页](https://github.com/4KAForever11)。点击「检查更新」会从公开的 GitHub Release 读取更新清单。如果 GitHub 提示请求过于频繁，请按提示的时间重试，也可以直接从 [Releases 下载页](https://github.com/4KAForever11/MiMo-TTS-free/releases/latest) 获取新版本。

发现新版本后，按当前使用的版本更新。应用会校验下载文件的大小和 SHA-256。

- **安装版**可在「关于」中下载安装程序。先保存需要的音频，再点击「退出并启动安装程序」，按向导完成更新。
- **便携版**可在「关于」中保存新版 ZIP。退出应用，将 ZIP 完整解压到新目录，再启动其中的 `MiMo TTS Studio.exe`。如果一直使用放在旧版 EXE 旁的 `.env` 文件，请将它一并复制到新目录。通过「API Key 设置」保存的密钥位于当前 Windows 用户配置目录。

## 制作第一段配音

1. 在「内置音色」中点击音色旁的播放按钮试听，再点击音色名称选中它。内置选项有冰糖、茉莉、苏打、白桦、Mia 和 Milo。
2. 输入文稿。若想自定义声音，点击顶部“音色设计”，填写诸如“温暖、语速适中的中文男声”的描述。
3. 点击“生成语音”。完成后在右侧“音频预览”中播放或暂停。
4. 点击“保存 WAV 文件”，在 Windows 保存窗口中选好文件夹和文件名，保存为 WAV。

使用「声音复刻」时选择参考 WAV 或 MP3 音频，输入要合成的文稿后开始生成。每次提交只发送当前选择的样本。

## 视频配音

1. 选择「视频配音」和音色，导入 SRT、WebVTT（`.vtt`）字幕或 TXT 文稿。支持 UTF-8 和常见中文 GBK 编码，文件最大 5 MB。
2. 在分段列表中修改台词。TXT 默认每个非空行一段，也可以按空行分段，段间停顿可设为 0 到 5 秒。切换分段方式会从原文重新读取。
3. 点击「选择目录并生成」。应用会在所选位置创建独立文件夹，逐段调用 MiMo，输出 `00001.wav`、`00002.wav` 等分段文件和 `完整配音.wav`。点击停止会在当前段完成后保留已生成的片段和部分音轨。
4. 在剪辑软件中将完整音轨放到视频零点。字幕起点前会自动补静音。台词超时会保留原速和完整声音，与下一段冲突时顺延，列表中标出受影响的段落。可用单段 WAV 单独调整。

## 从源码运行

在 Windows x64 上安装 Node.js 24 和 npm，然后在项目根目录运行：

```powershell
npm ci
Copy-Item .env.example .env
```

编辑 `.env` 填入密钥，再执行 `npm run dev`。若根目录已经有配置文件，可跳过复制步骤。应用使用 Electron、React、TypeScript 和 Vite。

## 测试与构建

```powershell
npm run build
npm test
npm start
```

测试包含生产版资源路径检查，因此需要先构建。打包时，请从 [Electron v45.2.2 官方发布页](https://github.com/electron/electron/releases/tag/v45.2.2) 下载 `electron-v45.2.2-win32-x64.zip`，保持原文件名放在项目根目录。执行 `npm run dist`，即可在 `release-public/` 找到安装版、便携 ZIP 和更新清单。

维护者每次发布 GitHub Release 时，请使用与 `package.json` 版本对应的标签（例如版本 `0.2.1` 对应 `v0.2.1`），并从本次构建上传以下三个文件，保留原文件名。

- `MiMo-TTS-Studio-Setup-<版本>-x64.exe`
- `MiMo-TTS-Studio-Portable-<版本>-x64.zip`
- `update.json`，记录版本号以及上述两个文件各自的 SHA-256 和字节数。重新打包后，请使用同次构建生成的清单。
