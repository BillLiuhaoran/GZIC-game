# GZIC 校园僵尸游戏开发规划

> **历史方案，已停用。** 项目已改用《云游华园》的五山校区原版地图，优先保留建筑与场景原貌。当前入口及工程位置见 [README](README.md)。

2026-12-14　｜　首关提案《闭馆以后》　｜　项目准备阶段

**已确定**　华南理工大学广州国际校区、3D 第一人称、简化画面但保留校园辨识度，先做单机，后续考虑合作联机。

**本轮建议**　先做 Windows 64 位键鼠版。用 Blender 编辑《云游华园》的广州国际校区模型，导出首关需要的区域，用 Godot 和 GDScript 自行编写玩法。开发顺序是先验证地图能用，再投入角色、音效和关卡细节。

**当前进度**　检查前目录为空，未初始化 Git。已核对本机、仓库说明、发布附件信息和部分建模源码。尚未下载或打开模型、安装引擎、创建游戏或实测帧率。下文中的时长、人数和帧率均为建议验收目标。

## 1　软件准备，按使用顺序

选择 Godot 的理由很具体。从现成的 Blender 模型出发，首关最需要的是导入场景、处理碰撞、让僵尸寻路和打包 Windows 程序。Godot 自带这些功能，标准版用 GDScript 就能开发。项目后期还可试做双人合作。无需为这个原型先买插件、租服务器或换显卡。

| 优先级 | 选项 | 具体操作与完成标准 |
|---|---|---|
| 先看效果 | [广州国际校区在线漫游](https://scut.bbroot.com/#gzic) | 用现有浏览器看 [E3 图书馆](https://scut.bbroot.com/#gzic/gzic2) 和 [曲水步桥](https://scut.bbroot.com/#gzic/gzic4)。记下熟悉的地标与明显差异，先不用外拍。 |
| 现在准备 | [Blender 5.3.1，Windows x64](https://www.blender.org/download/) | 与[上游建模说明](https://github.com/Geezer565/scut-campus-walk/blob/v1.0.7/modeling/README.md)对齐。选稳定版，旧版可查[官方 5.3 归档](https://download.blender.org/release/Blender5.3/)。打开工作副本，能单独显示图书馆集合，导出一个小型 GLB。 |
| 现在准备 | [Godot 4.8 stable，Windows x86_64 Standard](https://godotengine.org/download/archive/4.8-stable/) | 解压即可。新建 3D 项目，首选 Forward+ 渲染器，脚本选 GDScript。用内置编辑器即可。导入刚才的 GLB，能在第一人称下看见场景。 |
| 第一次打包前 | [Godot 同版本标准版导出模板](https://docs.godotengine.org/en/stable/tutorials/export/exporting_projects.html) | 在 编辑器 → 管理导出模板 中安装匹配版本，再到 项目 → 导出，添加 Windows Desktop，选 x86_64。关掉编辑器，从导出目录运行 EXE。若有同名 PCK，分发时一起保留。[Windows 导出说明](https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_windows.html) |
| 已有 | VS Code 1.148.0、Git 2.54.0、Git LFS 3.7.1 | 可沿用。项目开始开发时在根目录初始化 Git，首次提交大文件前设置 LFS，忽略 `game/.godot/` 和 `builds/`。[Godot 版本控制说明](https://docs.godotengine.org/en/stable/tutorials/best_practices/version_control_systems.html) |

**暂缓安装**　这条路径不需要 Unity Hub、Epic Games Launcher、完整 Visual Studio、.NET SDK、QGIS、摄影测量工具或联网服务器。电脑已有 SOLIDWORKS 2026，可以辅助核对单个道具的尺寸，校园场景统一在 Blender 里处理。

**只有从脚本重建地图才需准备 Python 依赖。** 本机 `D:\Programs\Python\Python313\python.exe` 为 3.13.14，已检出 NumPy 2.4.4、Pillow 12.2.0 和两款 Noto SC 字体，未检出 bpy 与 mapbox-earcut。上游记录的是 Python 3.13、bpy 5.3.1、NumPy 2.5.5、Pillow 13.0.0、mapbox-earcut 2.1.0。若以后重建，用独立虚拟环境，避免改动现有科研环境。上游脚本会初始化空场景。

## 2　哪些东西可以复用

从 [Geezer565 / 云游华园 v1.0.7](https://github.com/Geezer565/scut-campus-walk/releases/tag/v1.0.7) 的 Assets 取 [gzic.blend](https://github.com/Geezer565/scut-campus-walk/releases/download/v1.0.7/gzic.blend)，只需要这一个附件。源码 ZIP 和离线漫游 HTML 都不是本路线需要的模型文件。

| 核对项 | 本次查到的信息 |
|---|---|
| 版本 | 2026-12-12 发布的 v1.0.7，发布说明注明广州国际校区沿用上一版。 |
| 文件 | 28,959,585 字节。下面是 GitHub 提供的 SHA-256，供下载后比对，并非本地文件的实测值。 |
| 精度 | 作者说明楼高、间距和景观存在估算，室内与地形有简化。用作视觉参考，距离与通行性需要在游戏里校验。[模型说明](https://github.com/Geezer565/scut-campus-walk/blob/v1.0.7/README.md#L99) |
| 场景组织 | [建模脚本](https://github.com/Geezer565/scut-campus-walk/blob/v1.0.7/modeling/south/make.py#L1126-L1128) 分别创建“图书馆 · 知识之冠”和“水岸 · 曲水与步桥”。[生成逻辑](https://github.com/Geezer565/scut-campus-walk/blob/v1.0.7/modeling/south/base.py#L92-L108) 在集合内按材质合并几何，同色构件可能连在同一对象里。实际附件仍待打开确认。 |

SHA-256　`9c24304a9e9486b3fb203852eea40640390bbecb31b70b7dc32140aa2f3ced57`

### 第一次导入的操作清单

- [ ] 保留原始文件，在副本上操作。原始模型与制作源文件放在 Godot 项目目录之外，避免导入整座校园。
- [ ] 先显示图书馆集合，检查周围地面是否归属其他集合。第一轮只导出建筑、必要铺地和少量近景，树木、原相机、动画、灯光先不带入。
- [ ] 用 Blender 的 glTF 2.0 导出功能，选择 GLB 和仅导出所选对象。保持各分区使用同一原点与尺度。图书馆能正常显示后，再加一段水岸。[Godot 的格式建议](https://docs.godotengine.org/en/stable/tutorials/assets_pipeline/importing_3d_scenes/available_formats.html)
- [ ] 在 Godot 中用独立场景引用 GLB，先对比一个 1 米参考方块和第一人称视角。检查朝向、台阶高度、透明玻璃、水面、背面消失及材质缺失。若材质丢失，先恢复砖红、玻璃、水面三类主色。
- [ ] 分开维护外观、简化碰撞和[导航网格](https://docs.godotengine.org/en/stable/tutorials/navigation/navigation_introduction_3d.html)。手工给地面、墙、台阶和岸边制作简单碰撞，装饰格栅与草木无需逐面碰撞。用一只测试僵尸验证能绕行、有路时能到达玩家、不能穿墙或踏上水面。
- [ ] 替换一次 GLB 再运行，确认碰撞、任务和角色仍正常。若一整片水岸过重，先把它作为远景，用简单几何体补足近处步道。

后续建议用 `source_art/` 放可编辑副本，`game/` 放 Godot 工程与 GLB，`builds/` 放运行包，`credits/` 记录素材版本、许可与改动。这些目录目前没有创建。

## 3　首关《闭馆以后》

傍晚，图书馆外的虚构救援信标熄灭。玩家从滨水装置取回电池，返回后启动信标。亮灯后僵尸开始靠近，玩家坚持到倒计时结束即可获救。回程能看见逐段亮起的引导灯，让熟悉的校园景色同时承担指路作用。

**首版范围**　单局约 3–5 分钟，一条室外环路和一条可选短路，一种普通僵尸、一种虚构脉冲攻击、一种恢复道具。先做胜负、暂停、重开和音效反馈。关卡可以压缩空旷路段，任务装置和路线变化属于虚构设计。暂不开放完整楼内、载具、昼夜循环或全校自由探索。

| 阶段 | 实际产物 | 通过后再往下做 |
|---|---|---|
| 01　可运行 | Windows 测试包 | 编辑器关闭后能启动、移动、转头、退出。 |
| 02　可辨认 | 第一人称校园漫步 | 隐藏文字和校徽，选图书馆、外廊、滨水三幅画面，请两位熟悉校区的人分别辨认，目标是至少两幅都能被认出。未通过才按[现场补拍卡](output/pdf/GZIC_现场补拍卡.pdf)补拍。 |
| 03　可通关 | 一局单机玩法 | 去程与回程都能走，僵尸能绕行，胜负均可触发。连续重开三次，无上一局的敌人、任务状态或计时器残留。 |
| 04　可分发测试 | 独立运行包和来源页 | 在 1920×1080 下，用同一段路径分别测试空场景、10 只和 20 只僵尸，记录帧时间与卡顿位置。以 60 FPS 为优化目标。先测空场景和植被，再定位 AI 或寻路开销。 |
| 05　可选合作 | 双人局域网验证 | 同机双开通过后再测两台电脑。任一人取电池只结算一次，双方看到同一批僵尸和同一胜负。退出后可以正常重开。 |

**让联机有余地。** 本地玩家只负责输入、镜头、界面与本地反馈。玩家用编号区分，由统一的对局逻辑管理僵尸、生命值、物品、任务和胜负。单机使用 Godot 的[离线模式](https://docs.godotengine.org/en/stable/classes/class_offlinemultiplayerpeer.html)，未来可让房主运行同一套逻辑，先试 [ENet 双人合作](https://docs.godotengine.org/en/stable/tutorials/networking/high_level_multiplayer.html)。多人同步、断线处理、延迟及校园网互通要另外测试，公网中继与账号服务留待有需求时评估。

## 4　电脑和素材管理

本机为 Windows 11 64 位、Ryzen 7 3700X（8 核 16 线程）、约 32 GB 内存、RTX 2070 8 GB。足够开始小场景验证，完整校园实际性能取决于几何、材质、植被、灯光和角色数量。[Godot 硬件建议](https://docs.godotengine.org/en/stable/about/system_requirements.html)

- E 盘还剩约 158 GB，项目继续留在这里。C 和 E 同属一块 NVMe 固态盘。D 和 F 同属另一块机械硬盘，分别约剩 870 和 687 GB，可任选一个存原始附件和历史备份。D 与 F 互相复制无法防范同一块硬盘损坏。
- 无需等实拍素材才开工。首次测试先用简单模型替代僵尸，确认玩法后再找一套许可清晰、带待机、移动、受击和倒地动画的角色，补齐环境声、脚步声和任务提示音。记录来源，避免将未核实许可的素材装入发表版。
- 现场只补影响识别的差异。图书馆的外挑轮廓、竖向格栅和绿色基座优先于细碎贴图。[校方图书馆介绍](https://news.scut.edu.cn/2023/1211/c41a48064/page.htm) · [校区风光](https://www2.scut.edu.cn/gzic/30322/list.htm)

## 5　发布前保留这些记录

以[项目分项授权](https://github.com/Geezer565/scut-campus-walk/blob/v1.0.7/README.md#L113-L119)和[来源说明](https://github.com/Geezer565/scut-campus-walk/blob/v1.0.7/SOURCES.md)为准。仓库首页显示的 GPL 标签不能概括所有文件。

| 内容 | 建议处理 |
|---|---|
| 作者原创模型 | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。保留作者、作品链接、许可链接及真实改动说明。 |
| 漫游和建模程序 | [GPL-3.0-only](https://github.com/Geezer565/scut-campus-walk/blob/v1.0.7/LICENSE)。按当前路线独立写 Godot 玩法，避免混入上游程序。若以后引入并分发其程序代码，另查相应的源码提供等义务。 |
| 地图数据 | 标注 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，保留[上游数据链接](https://github.com/Geezer565/scut-campus-walk/blob/v1.0.7/modeling/south/gzic-map.json)。若另行公开使用改编数据库，核对 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 中的共享和提供要求。[游戏署名位置指引](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines#Computer_games_and_simulations) |
| 照片和标识 | 上游实景照片另按 CC BY-SA 4.0 授权，首版不随包使用。先移除或替换校徽、原题字和品牌标识。校名、商标及第三方建筑设计等未纳入原创模型许可，公开发行前逐项核对，清楚标明是非官方虚构作品。 |
| 游戏引擎 | 分发运行包时一并处理 [Godot 和相关第三方许可声明](https://godotengine.org/license/)。 |

**署名草稿，完成转换后按实际情况填写**

> 校园模型改编自 [Geezer565 / 云游华园 v1.0.7](https://github.com/Geezer565/scut-campus-walk/releases/tag/v1.0.7)，原创模型采用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。实际修改内容〔填写分区裁剪、格式转换、材质调整等已发生的改动〕。地图数据 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，[ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)，[整理数据来源](https://github.com/Geezer565/scut-campus-walk/tree/v1.0.7/modeling/south)。本游戏为非官方虚构作品。
