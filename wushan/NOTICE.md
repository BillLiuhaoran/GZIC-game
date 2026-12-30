# 场景与程序来源

本地修改于 2026-12-15。上游项目为 [Geezer565 / 云游华园 v1.0.7](https://github.com/Geezer565/scut-campus-walk/tree/v1.0.7)，非学校官方作品。

试玩版新增的脉冲道具、普通丧尸和补给模型采用本地程序生成的几何体。成年角色均为虚构设计，和现实中的学校、个人无关。陶吉吉包的巧克力脸部图案和华农学士酸牛奶的折顶纸盒、包装文字及标识依据用户提供的两张实物照片重绘，游戏中未嵌入原照片。遇见小面参考[红白面碗说明](https://www1.hkexnews.hk/listedco/listconews/sehk/2025/1127/2025112700010_c.pdf)的轮廓及配色。商品名称与包装图案仅用于本地试玩。

- 程序基于 [scut-campus-walk](https://github.com/Geezer565/scut-campus-walk) 的 GPL-3.0-only 代码。本改编程序采用同一许可，见 [LICENSE](LICENSE)。保留五山 WebGL 渲染函数，改写地形查询接口，从漫游程序提取地面位置及碰撞查询，替换操作、地图和界面代码，增加奔跑、跳跃及独立手持渲染图层。源文件位于本目录，提取脚本为 [prepare_wushan.py](../tools/prepare_wushan.py)。
- 原创场景、几何和预览图由 [Geezer565 / 云游华园](https://github.com/Geezer565/scut-campus-walk) 提供，采用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。从原版离线发布页单独提取五山场景和地图、20 张地面预览图，未重建建筑或重绘场景。五山场景压缩数据 SHA-256 为 `46c1922d8872bb9fbe63c62598e18a57bea95c0426f5e021028b4aa20be46123`。
- 地图数据 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，采用 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)。[五山校内及周边数据](https://github.com/Geezer565/scut-campus-walk/tree/v1.0.7/modeling/wushan)。
- 五山南门碑文轮廓由上游依据 [Liuxingy 的照片](https://commons.wikimedia.org/wiki/File:华南理工大学五山校区南门石碑后文字.jpg) 制作，按 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) 署名。标识、字体、第三方建筑设计等详见[上游来源说明](https://github.com/Geezer565/scut-campus-walk/blob/v1.0.7/SOURCES.md)。

- 终章抵达镜头使用同一离线包的大学城场景及其首站预览图，沿用上述 Geezer565 / 云游华园、CC BY 4.0 署名。由 [pack_town.cjs](../tools/pack_town.cjs) 提取，原场景未改建。接驳广播为原创台词，使用本地 Windows 中文合成语音。
