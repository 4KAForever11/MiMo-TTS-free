# MiMo TTS Studio

一个在 Windows 上使用小米 MiMo API 制作配音的桌面应用。输入文稿后，可以先试听音色，再合成、播放和保存 WAV 文件。界面支持浅色和深色模式。语音合成和音色试听均需要联网，并使用你自己的 MiMo API 账户额度。

## 下载与配置

从 [GitHub Releases](https://github.com/4KAForever11/MiMo-TTS-free/releases/latest) 下载 Windows x64 版本。

- **安装版**：运行文件名带 `Setup` 的 EXE，按提示安装。
- **便携版**：将文件名带 `Portable` 的 ZIP 完整解压，再打开目录里的 `MiMo TTS Studio.exe`。移动便携版时请保留整个目录。

在 [小米 MiMo 开放平台](https://platform.xiaomimimo.com/console/api-keys) 获取 API Key。在 **应用主程序** `MiMo TTS Studio.exe` 所在目录新建名为 `.env` 的文本文件，并填入下面一行。安装版可以右键桌面快捷方式，选择“打开文件所在的位置”。请确认文件名没有额外的 `.txt` 后缀。

```dotenv
mimo_token=在这里填写自己的API密钥
```

如果应用目录无法写入，可以改用 Windows 用户环境变量 `mimo_token`，设置后重新启动应用。发行包不包含密钥。提交合成时，应用会将待朗读文本及相应音色参数发送给小米。计费及模型可用性以 [MiMo 语音合成文档](https://mimo.mi.com/docs/zh-CN/quick-start/usage-guide/audio/speech-synthesis-v2.5) 为准。

## 制作第一段配音

1. 在左侧点击音色旁的耳机按钮试听，再点击音色名称选中它。内置选项有冰糖、茉莉、苏打、白桦、Mia 和 Milo。
2. 输入文稿。若想自定义声音，点击“设计一个音色”，填写诸如“温暖、语速适中的中文男声”的描述。
3. 点击“开始合成”。完成后在右侧“音频结果”中播放或暂停。
4. 点击“选择保存位置”，在 Windows 保存窗口中选好文件夹和文件名，保存为 WAV。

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

测试包含生产版资源路径检查，因此需要先构建。运行 `npm run dist` 可在 `release-public/` 生成安装版和便携 ZIP。默认由 electron-builder 获取匹配的 Electron。如果已经下载官方 Windows x64 运行时，可在项目根目录使用本地压缩包：

```powershell
npm run build
npx --no-install electron-builder --win nsis zip --x64 --publish never -c.electronDist=electron-v45.2.2-win32-x64.zip
```
