# 自动切图分辨率调整工具

[下载 Windows x64 便携版 v1.0.3](https://github.com/catxuan-design/Image-Slicer-and-Resizer/releases/tag/v1.0.3)。完整解压 Windows ZIP，保留 program，双击「自动切图分辨率调整工具.exe」。在本机导入图片、设置多档输出尺寸并批量导出。界面依赖 Windows 上的 WebView2 运行环境。

## 版本记录

### v1.0.3

- 修复图片从列表移除后，无法重新添加同一路径文件的问题。

### v1.0.2

- 发布 Windows x64 便携版，支持批量切图和多档分辨率导出。
- 附 Photoshop 参考线自动切图脚本 v2.1。

## Photoshop 参考线自动切图

另附 v2.1 JSX，在 Photoshop 打开带参考线的文档后，通过「文件 → 脚本 → 浏览」运行。此脚本会新增图层，建议先复制文档。它独立于 Windows 便携工具。

源码与运行包分开；不含本机日志、个人配置或素材。源码打包依赖见 requirements-lock.txt。
