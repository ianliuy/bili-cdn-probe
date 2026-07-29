# Bili CDN Probe

A Chrome Manifest V3 extension that measures Bilibili media CDN performance and redirects playback requests to the fastest known-safe mirror.

> Experimental project. Bilibili can change its player APIs, media hosts, and token rules at any time.

## Features

- Probes Bilibili media hosts with configurable 1–16 MB byte-range samples.
- Reports throughput and time to first byte for each host.
- Offers Quick, Safe, and Full probe pools.
- Confirms the fastest candidates with a second measurement to reduce one-off spikes.
- Automatically selects the fastest usable `*.bilivideo.com` target.
- Can periodically re-run probes with `chrome.alarms`.
- Supports manual host selection and an instant enable/disable switch.
- Keeps settings and results in local extension storage.

## Install from source

1. Download or clone this repository.
2. Open `chrome://extensions` in Chrome.
3. Enable **Developer mode**.
4. Select **Load unpacked**.
5. Choose the repository folder.
6. Open a Bilibili video, click the extension, and select **Run probe**.

After changing the source, return to `chrome://extensions` and reload the extension.

## Probe modes

| Mode | Hosts tested | Intended use |
| --- | --- | --- |
| Quick | Core, known-safe mirrors | Fast comparison |
| Safe | Every host marked as a safe rewrite target | Recommended default |
| Full | Safe, legacy, observed, and experimental hosts | Diagnostics and research |

Full mode may measure hosts that cannot safely replace the current playback host. Only known-safe `*.bilivideo.com` targets are eligible for automatic selection.

## Settings

- **Sample:** Number of megabytes requested from each candidate host.
- **Sleep:** Delay between host probes. A modest delay reduces burst traffic.
- **Retry failed hosts:** Repeats failed measurements after the configured delay.
- **Confirm top:** Re-tests the fastest safe hosts. The lower of the two throughput results becomes the stable score.
- **Auto Reselect:** Periodically probes in the background and updates the selected host.

Automatic probing is separate from the manual **Run probe** action. Chrome may delay background alarms when the browser or device is idle.

## How it works

The extension observes media URLs exposed by the current Bilibili page. If none is available, it attempts to obtain a sample URL from a default public video page. During a probe it:

1. Temporarily disables the active redirect rule.
2. requests a byte range from each candidate host;
3. records throughput and first-byte latency;
4. optionally confirms the leading safe candidates; and
5. installs a Manifest V3 dynamic redirect rule for the best safe host.

The extension also rewrites supported Bilibili player responses in the page context so newly created media requests use the selected host.

## Permissions

| Permission | Why it is needed |
| --- | --- |
| `declarativeNetRequest` | Redirect eligible Bilibili media requests to the selected host |
| `storage` | Save settings, probe results, and the selected host locally |
| `tabs` | Ask the active Bilibili tab for a current media sample |
| `alarms` | Schedule optional automatic re-selection |
| Bilibili/CDN host access | Fetch probe samples and modify eligible playback requests |

## Privacy and network usage

- The extension has no analytics service and does not send data to a developer-operated server.
- Settings and measurements stay in `chrome.storage.local`.
- Probes download partial media ranges, so larger samples and wider pools use more bandwidth.
- Requests still go to Bilibili or media CDN hosts listed in the extension.

You should review the source and requested permissions before loading any unpacked browser extension.

## Limitations

- Results describe the current network path and may change with time, ISP routing, VPN use, or Wi-Fi conditions.
- First-byte latency is displayed for diagnosis; automatic selection ranks by stable throughput.
- Akamai- or Gcore-like overseas paths are not blindly synthesized. TLS, signatures, and token rules can make an observed host unsuitable as a generic rewrite target.
- The extension does not bypass account, payment, copyright, or regional access controls.
- This project is not affiliated with or endorsed by Bilibili.

## Project structure

| File | Role |
| --- | --- |
| `manifest.json` | Chrome MV3 manifest and permissions |
| `background.js` | Probing, ranking, scheduling, and dynamic redirect rules |
| `nodes.js` | Candidate CDN catalog and safety classification |
| `page-main.js` | Page-context media URL observation and rewriting |
| `bridge.js` | Communication between the extension and page contexts |
| `popup.html`, `popup.css`, `popup.js` | Extension controls and probe results |

## Development checks

The project has no build step or runtime dependencies. With Node.js installed:

```powershell
Get-ChildItem *.js | ForEach-Object { node --check $_.FullName }
node -e "JSON.parse(require('fs').readFileSync('manifest.json', 'utf8'))"
```

The same syntax and manifest checks run in GitHub Actions.

## 中文简介

Bili CDN Probe 是一个 Chrome Manifest V3 实验性扩展。它会对 B 站视频 CDN 节点进行分段测速，并只从标记为安全的 `*.bilivideo.com` 节点中自动选择稳定速度最快的目标。测速结果和设置保存在浏览器本地，不会上传到开发者服务器。

安装方法：在 `chrome://extensions` 中开启“开发者模式”，点击“加载已解压的扩展程序”，然后选择本仓库目录。建议日常使用 **Safe** 模式；**Full** 模式包含仅供诊断的实验性节点。
