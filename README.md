# cczu-courseweek

**[下载 Android 安装包（v1.4 APK）](https://github.com/datouyyyyy/cczu-courseweek/releases/download/v1.4/cczu-courseweek-1.4.apk)** · 支持 Android 8.0 及以上

![挥手奶娃](app/src/main/assets/naiwa.png)

常州大学学生使用的非官方安卓课表，支持课程导入、当日课程、整周课表、每日待办及离线查看。

## 安装或更新至 1.4

下载后，在安卓设备上打开 APK 即可安装。已安装 v1.3 的用户可打开 **设置 → 检查更新**，下载后按安卓系统提示覆盖安装，保留已有课表和待办。

## 导入课表

1. 打开 **设置 → 从教务系统导入**，选择一网通办或学校 WebVPN。
2. 在学校页面登录，打开当前学期的个人课表。识别到课程后点 **核对课表**，检查周次、节次、教室及未识别项。
3. 核对第一教学周的周一日期，再保存。学校调课后，可以重新导入。也支持从已保存的 HTML 课表导入。

## 手动添加与课表背景

- 打开应用即可查看本周周一到周日的课程和节次时间。用左右按钮切换教学周，点星期查看单日课程与待办。
- 在课表中点 **添加课程**，填写星期、节次、周次和教室。点开自定义课程可编辑或删除，重新导入学校课表时也会保留手动添加的课程。
- 打开 **设置 → 课表背景**，可选择本机图片、自定义颜色或恢复默认。背景图片保存在设备上。
- 打开 **设置 → 检查更新**，有新版时点击 **下载并安装**，然后在安卓系统页面确认安装。

## 本地构建

用 Android Studio 打开仓库根目录，使用 JDK 17、Android SDK 35。Windows 执行 `gradlew.bat assembleDebug`，macOS 或 Linux 执行 `./gradlew assembleDebug`。调试 APK 位于 `app/build/outputs/apk/debug/`。

应用代码在 `app/src/main/java/`，课表解析、页面及本地待办在 `app/src/main/assets/`。自行分发的版本需使用自己的签名密钥。维护独立更新渠道时，请在 AppUpdates.java 配置自己的 HTTPS 地址，并发布对应的版本清单和同签名安装包。

## 数据与网络

网页登录和课表识别在设备上完成。课表、待办及学校登录信息不会上传到应用更新站。手动检查更新时，应用访问版本清单。下载后检查文件摘要、包名、版本号及应用签名，再交给安卓确认安装。

## 许可证

应用源码按 **GNU GPL v3.0 only**（SPDX 标识 `GPL-3.0-only`）发布，见 [LICENSE](LICENSE)。Gradle Wrapper 及其启动脚本保留原有 Apache 2.0 许可，见 [Gradle 许可证](licenses/Gradle-Apache-2.0.txt)。
