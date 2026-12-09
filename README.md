# 节假日日历

直接用浏览器打开根目录的 `index.html`，或在项目目录运行 `python3 -m http.server 4173` 后访问 http://localhost:4173。

全年视图支持点击查看日期、拖拽选择日期范围，以及按住 Ctrl 或 ⌘ 点选不连续日期。月视图支持点击或用方向键选择日期。日历以北京时间定位今天。公历和农历可查询 2013–2028 年，放假调休数据收录至 2027 年。

`assets/holidays.js` 按国务院通知的年份维护节日安排，格式为 `[节日名称, 放假首日, 放假末日, 补班日期列表]`。跨年期间的标记自动出现在对应公历月份。2013–2026 年数据基于 [holiday-cn](https://github.com/NateScarlet/holiday-cn/tree/2026.01.01) 整理，纳入通知中的周末连休。2027 年安排根据国务院办公厅通知录入，各年份的原文链接保存在数据中。

农历、节日与节气由本地的 [lunar-javascript 1.7.8](https://github.com/6tail/lunar-javascript) 提供。第三方许可证位于 `assets/vendor/`。

## 静态打包

运行 `node scripts/build-static.mjs`，将入口和资源复制到 `dist/`。部署到子路径时，可传入 `--base=/tool/rili/ --outDir dist`。打包脚本只依赖 Node.js。
