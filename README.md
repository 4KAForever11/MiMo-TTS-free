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

## 制作第一段配音

1. 在「内置音色」中点击音色旁的播放按钮试听，再点击音色名称选中它。内置选项有冰糖、茉莉、苏打、白桦、Mia 和 Milo。
2. 输入文稿。若想自定义声音，点击顶部“音色设计”，填写诸如“温暖、语速适中的中文男声”的描述。
3. 点击“生成语音”。完成后在右侧“音频预览”中播放或暂停。
4. 点击“保存 WAV 文件”，在 Windows 保存窗口中选好文件夹和文件名，保存为 WAV。

使用「声音复刻」时选择参考 WAV 或 MP3 音频，输入要合成的文稿后开始生成。每次提交只发送当前选择的样本。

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

测试包含生产版资源路径检查，因此需要先构建。打包时，请从 [Electron v45.2.2 官方发布页](https://github.com/electron/electron/releases/tag/v45.2.2) 下载 `electron-v45.2.2-win32-x64.zip`，保持原文件名放在项目根目录。执行 `npm run dist`，即可在 `release-public/` 找到安装版和便携 ZIP。
